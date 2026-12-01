const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'for',
  'with',
  'and',
  'or',
  'of',
  'in',
  'on',
  'to',
  'by',
  'at',
  'from',
  'price',
  'buy',
  'online',
  'shop',
  'store',
]);

const ACCESSORY_KEYWORDS = new Set([
  'case',
  'cases',
  'cover',
  'covers',
  'protector',
  'protectors',
  'tempered',
  'glass',
  'hydrogel',
  'skin',
  'skins',
  'pouch',
  'sleeve',
  'holder',
  'stand',
  'mount',
  'strap',
  'band',
  'lanyard',
  'sticker',
  'stickers',
  'cable',
  'charger',
  'adapter',
  'bumper',
  'backcover',
  'shockproof',
  'magsafe',
  'lens',
  'keyring',
  'keychain',
]);

const ACCESSORY_PHRASE_RE =
  /\b(case\s+for|cover\s+for|back\s+cover|silicone\s+case|clear\s+case|leather\s+case|magsafe\s+case|magnetic\s+case|shockproof\s+case|phone\s+case|screen\s+protector|tempered\s+glass|privacy\s+glass|camera\s+lens\s+protector|hydrogel\s+film|charging\s+cable|data\s+cable|wall\s+charger|power\s+adapter|watch\s+strap|watch\s+band|laptop\s+sleeve|dust\s+plug|phone\s+holder|car\s+mount)\b/i;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function extractStrictQueryTokens(query: string): string[] {
  const normalized = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return [];
  const rawTokens = normalized.split(' ').filter(Boolean);
  const meaningful = rawTokens.filter((t) => !STOP_WORDS.has(t));
  return meaningful.length > 0 ? meaningful : rawTokens;
}

function titleContainsToken(
  normalizedTitle: string,
  titleWords: string[],
  token: string
): boolean {
  // Exact word match
  if (titleWords.includes(token)) {
    return true;
  }

  // Handle simple pluralization / singularization for alphabetic words >= 4 chars
  if (/^\p{L}{4,}$/u.test(token)) {
    if (token.endsWith('es') && titleWords.includes(token.slice(0, -2))) {
      return true;
    }
    if (token.endsWith('s') && titleWords.includes(token.slice(0, -1))) {
      return true;
    }
    if (
      titleWords.includes(`${token}s`) ||
      titleWords.includes(`${token}es`)
    ) {
      return true;
    }
  }

  // Strictly match numeric/model tokens without matching partial larger numbers (e.g. "15" != "1500" or "15.6")
  if (/^\d+$/u.test(token)) {
    const numRe = new RegExp(
      `(?<![\\p{N}.])${escapeRegex(token)}(?![\\p{N}.])`,
      'u'
    );
    if (numRe.test(normalizedTitle)) {
      return true;
    }
  }

  // Allow concatenated brand+model token like "iphone15" if query had "15" or "iphone"
  if (/^[\p{L}\p{N}]{3,}$/u.test(token) && !/^\d+$/u.test(token)) {
    const boundaryRe = new RegExp(
      `(?<![\\p{L}\\p{N}])${escapeRegex(token)}(?![\\p{L}\\p{N}])`,
      'u'
    );
    if (boundaryRe.test(normalizedTitle)) {
      return true;
    }
  }

  return false;
}

export function strictMatchesSearchQuery(title: string, query: string): boolean {
  const cleanQuery = query.trim();
  if (!cleanQuery) return true;

  const queryTokens = extractStrictQueryTokens(cleanQuery);
  if (queryTokens.length === 0) return true;

  const normalizedTitle = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}.\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalizedTitle) return false;

  const titleWords = normalizedTitle
    .replace(/\./g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  // Check if query intentionally targets an accessory
  const queryWantsAccessory = queryTokens.some((tok) =>
    ACCESSORY_KEYWORDS.has(tok)
  );
  if (!queryWantsAccessory) {
    if (ACCESSORY_PHRASE_RE.test(title)) {
      return false;
    }
    // Reject titles where the dominant product nouns are accessory nouns while query is not an accessory
    const titleAccessoryHits = titleWords.filter((w) =>
      ACCESSORY_KEYWORDS.has(w)
    );
    if (
      titleAccessoryHits.length > 0 &&
      (titleWords[0] === titleAccessoryHits[0] ||
        titleWords[1] === titleAccessoryHits[0] ||
        titleAccessoryHits.length >= 2 ||
        /\bfor\b/i.test(normalizedTitle))
    ) {
      return false;
    }
  }

  // Every meaningful search token must match in the title
  for (const tok of queryTokens) {
    if (!titleContainsToken(normalizedTitle, titleWords, tok)) {
      return false;
    }
  }

  return true;
}

export function scoreStrictSearchMatch(title: string, query: string): number {
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) return 0;

  const normalizedTitle = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const normalizedQuery = cleanQuery
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let score = 0;
  if (normalizedTitle === normalizedQuery) score += 100;
  if (normalizedTitle.startsWith(normalizedQuery)) score += 60;
  if (normalizedTitle.includes(normalizedQuery)) score += 40;

  const tokens = extractStrictQueryTokens(cleanQuery);
  let lastIndex = -1;
  let inOrder = true;
  for (const tok of tokens) {
    const idx = normalizedTitle.indexOf(tok);
    if (idx <= lastIndex) {
      inOrder = false;
      break;
    }
    lastIndex = idx;
  }
  if (inOrder && tokens.length > 1) score += 20;

  // Prefer concise, focused titles over keyword-stuffed spam listings
  score -= Math.min(15, Math.floor(normalizedTitle.length / 15));
  return score;
}

function normalizeSearchSynonyms(text: string): string {
  return text
    .toLowerCase()
    .replace(/\bt\s*-?\s*shirts?\b/g, 'tshirt')
    .replace(/\btees\b/g, 'tee')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scoreRelatedSearchMatch(title: string, query: string): number {
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) return 0;

  const normalizedTitle = normalizeSearchSynonyms(title);
  const normalizedQuery = normalizeSearchSynonyms(cleanQuery);
  const titleWords = normalizedTitle.split(/\s+/).filter(Boolean);
  const queryTokens = extractStrictQueryTokens(normalizedQuery);

  let matchedCount = 0;
  for (const tok of queryTokens) {
    if (titleContainsToken(normalizedTitle, titleWords, tok)) {
      matchedCount += 1;
    }
  }

  // Strictly return 0 if zero meaningful query tokens appear in title
  if (queryTokens.length > 0 && matchedCount === 0) {
    return 0;
  }

  let score = scoreStrictSearchMatch(normalizedTitle, normalizedQuery);
  if (queryTokens.length > 0) {
    const matchRatio = matchedCount / queryTokens.length;
    if (matchedCount === queryTokens.length) {
      score += 120;
    } else if (matchedCount > 0) {
      score += Math.round(matchRatio * 65);
    }
  }

  return Math.max(1, score);
}


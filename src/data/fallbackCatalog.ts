import { formatLocalPrice } from './countries';
import type {
  CategoryId,
  CountryInfo,
  ProductResult,
  StoreOffer,
} from '../types';
import { enrichProductStoreComparisons } from '../utils/storeComparisons';
import { scoreRelatedSearchMatch } from '../utils/strictSearchMatch';

interface CatalogStoreSeed {
  storeName: string;
  storeShortCode: string;
  storeColor: string;
  usdPrice: number;
  url: string;
  delivery?: string;
}

interface CatalogProductSeed {
  id: string;
  title: string;
  brand: string;
  category: Exclude<CategoryId, 'all'>;
  rating: number;
  reviewCount: number;
  imageUrl: string;
  freshnessTier: 'new_minutes' | 'new_hours' | 'recent_days' | 'catalog';
  originalUsdPrice?: number;
  isFlashSale?: boolean;
  isTrending?: boolean;
  stores: CatalogStoreSeed[];
}

const CATALOG_SEEDS: CatalogProductSeed[] = [
  // --- Apparel & T-Shirts (Flash Sales & Affordable Deals) ---
  {
    id: 'cat-fashion-cotton-tee-3pack',
    title: 'Essential 100% Combed Cotton Crew Neck T-Shirt (3-Pack)',
    brand: 'UrbanBasics',
    category: 'fashion',
    rating: 4.8,
    reviewCount: 4180,
    imageUrl: '/src/assets/images/catalog_tshirt_apparel_1796121474531.jpg',
    freshnessTier: 'new_minutes',
    originalUsdPrice: 28,
    isFlashSale: true,
    isTrending: true,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 13.5,
        url: 'https://www.daraz.pk/catalog/?q=cotton+crew+neck+t+shirt+pack',
        delivery: 'Flash Sale • Free shipping',
      },
      {
        storeName: 'AliExpress',
        storeShortCode: 'AE',
        storeColor: '#E62E04',
        usdPrice: 14.9,
        url: 'https://www.aliexpress.com/wholesale?SearchText=cotton+crew+neck+t+shirt+3+pack',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 18.5,
        url: 'https://www.amazon.com/s?k=cotton+crew+neck+t+shirt+3+pack',
      },
    ],
  },
  {
    id: 'cat-fashion-nike-dri-fit-tshirt',
    title: 'Nike Sportswear Club Men Cotton Graphic T-Shirt',
    brand: 'Nike',
    category: 'fashion',
    rating: 4.8,
    reviewCount: 2840,
    imageUrl: '/src/assets/images/catalog_tshirt_apparel_1796121474531.jpg',
    freshnessTier: 'new_minutes',
    originalUsdPrice: 35,
    isFlashSale: true,
    isTrending: true,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 19,
        url: 'https://www.daraz.pk/catalog/?q=Nike+cotton+t+shirt',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 22.5,
        url: 'https://www.amazon.com/s?k=Nike+Sportswear+Club+T-Shirt',
      },
      {
        storeName: 'AliExpress',
        storeShortCode: 'AE',
        storeColor: '#E62E04',
        usdPrice: 20.5,
        url: 'https://www.aliexpress.com/wholesale?SearchText=Nike+cotton+t+shirt',
      },
    ],
  },
  {
    id: 'cat-fashion-oversized-tshirt',
    title: 'Heavyweight 240GSM Oversized Streetwear Drop-Shoulder T-Shirt',
    brand: 'StreetCraft',
    category: 'fashion',
    rating: 4.7,
    reviewCount: 1930,
    imageUrl: '/src/assets/images/catalog_tshirt_apparel_1796121474531.jpg',
    freshnessTier: 'new_hours',
    originalUsdPrice: 22,
    isFlashSale: true,
    stores: [
      {
        storeName: 'AliExpress',
        storeShortCode: 'AE',
        storeColor: '#E62E04',
        usdPrice: 10.9,
        url: 'https://www.aliexpress.com/wholesale?SearchText=heavyweight+oversized+cotton+t+shirt',
      },
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 11.8,
        url: 'https://www.daraz.pk/catalog/?q=oversized+cotton+t+shirt',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 15.9,
        url: 'https://www.amazon.com/s?k=heavyweight+oversized+cotton+t+shirt',
      },
    ],
  },
  {
    id: 'cat-fashion-polo-slim-tshirt',
    title: 'Classic Pique Cotton Slim-Fit Polo Collar T-Shirt',
    brand: 'PoloCraft',
    category: 'fashion',
    rating: 4.6,
    reviewCount: 1470,
    imageUrl: '/src/assets/images/catalog_tshirt_apparel_1796121474531.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 29,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 14.5,
        url: 'https://www.daraz.pk/catalog/?q=pique+cotton+polo+t+shirt',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 19.9,
        url: 'https://www.amazon.com/s?k=mens+slim+fit+cotton+polo+t+shirt',
      },
    ],
  },
  {
    id: 'cat-fashion-adidas-gym-tee',
    title: 'Adidas Aeroready Training Breathable Sports T-Shirt',
    brand: 'Adidas',
    category: 'fashion',
    rating: 4.8,
    reviewCount: 2210,
    imageUrl: '/src/assets/images/catalog_tshirt_apparel_1796121474531.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 32,
    isFlashSale: true,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 17.5,
        url: 'https://www.daraz.pk/catalog/?q=Adidas+sports+t+shirt',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 21.0,
        url: 'https://www.amazon.com/s?k=Adidas+Aeroready+T-Shirt',
      },
    ],
  },

  // --- Books & Reading (Always available for book searches & budget deals) ---
  {
    id: 'cat-book-atomic-habits',
    title: 'Atomic Habits by James Clear (Paperback Book)',
    brand: 'Penguin',
    category: 'fashion',
    rating: 4.9,
    reviewCount: 18420,
    imageUrl: '/src/assets/images/catalog_books_stack_1796124028785.jpg',
    freshnessTier: 'new_minutes',
    originalUsdPrice: 27,
    isFlashSale: true,
    isTrending: true,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 5.5,
        url: 'https://www.daraz.pk/catalog/?q=Atomic+Habits+Book',
        delivery: 'Bestseller Deal',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 13.8,
        url: 'https://www.amazon.com/s?k=Atomic+Habits+James+Clear+Book',
      },
      {
        storeName: 'AliExpress',
        storeShortCode: 'AE',
        storeColor: '#E62E04',
        usdPrice: 7.2,
        url: 'https://www.aliexpress.com/wholesale?SearchText=Atomic+Habits+English+Book',
      },
    ],
  },
  {
    id: 'cat-book-psychology-money',
    title: 'The Psychology of Money by Morgan Housel (Book)',
    brand: 'Harriman',
    category: 'fashion',
    rating: 4.8,
    reviewCount: 9640,
    imageUrl: '/src/assets/images/catalog_books_stack_1796124028785.jpg',
    freshnessTier: 'new_hours',
    originalUsdPrice: 22,
    isFlashSale: true,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 4.9,
        url: 'https://www.daraz.pk/catalog/?q=The+Psychology+of+Money+Book',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 11.9,
        url: 'https://www.amazon.com/s?k=The+Psychology+of+Money+Book',
      },
    ],
  },
  {
    id: 'cat-book-rich-dad-poor-dad',
    title: 'Rich Dad Poor Dad by Robert Kiyosaki (Paperback Book)',
    brand: 'Plata',
    category: 'fashion',
    rating: 4.8,
    reviewCount: 14210,
    imageUrl: '/src/assets/images/catalog_books_stack_1796124028785.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 19,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 4.5,
        url: 'https://www.daraz.pk/catalog/?q=Rich+Dad+Poor+Dad+Book',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 9.8,
        url: 'https://www.amazon.com/s?k=Rich+Dad+Poor+Dad+Book',
      },
    ],
  },
  {
    id: 'cat-book-alchemist',
    title: 'The Alchemist by Paulo Coelho (Anniversary Edition Book)',
    brand: 'HarperOne',
    category: 'fashion',
    rating: 4.9,
    reviewCount: 11850,
    imageUrl: '/src/assets/images/catalog_books_stack_1796124028785.jpg',
    freshnessTier: 'catalog',
    originalUsdPrice: 18,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 4.2,
        url: 'https://www.daraz.pk/catalog/?q=The+Alchemist+Paulo+Coelho+Book',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 10.5,
        url: 'https://www.amazon.com/s?k=The+Alchemist+Paulo+Coelho+Book',
      },
    ],
  },

  // --- Budget / Discounted Flash Sale Electronics & Accessories ---
  {
    id: 'cat-audio-soundcore-anc',
    title: 'Anker Soundcore Liberty 4 NC Wireless Earbuds Hi-Res',
    brand: 'Anker',
    category: 'electronics',
    rating: 4.7,
    reviewCount: 2410,
    imageUrl: '/src/assets/images/catalog_audio_earbuds_1796120275892.jpg',
    freshnessTier: 'new_minutes',
    originalUsdPrice: 99,
    isFlashSale: true,
    isTrending: true,
    stores: [
      {
        storeName: 'AliExpress',
        storeShortCode: 'AE',
        storeColor: '#E62E04',
        usdPrice: 54,
        url: 'https://www.aliexpress.com/wholesale?SearchText=Soundcore+Liberty+4+NC',
      },
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 59,
        url: 'https://www.daraz.pk/catalog/?q=Soundcore%20Liberty%204%20NC',
      },
      {
        storeName: 'PriceOye',
        storeShortCode: 'PO',
        storeColor: '#0284C7',
        usdPrice: 64,
        url: 'https://priceoye.pk/search?q=Soundcore%20Liberty%204%20NC',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 69,
        url: 'https://www.amazon.com/s?k=Soundcore+Liberty+4+NC',
      },
    ],
  },
  {
    id: 'cat-elec-powerbank-anker',
    title: 'Anker 20000mAh 65W PD Fast Charging Power Bank',
    brand: 'Anker',
    category: 'electronics',
    rating: 4.8,
    reviewCount: 3120,
    imageUrl: '/src/assets/images/catalog_audio_earbuds_1796120275892.jpg',
    freshnessTier: 'new_minutes',
    originalUsdPrice: 59,
    isFlashSale: true,
    stores: [
      {
        storeName: 'AliExpress',
        storeShortCode: 'AE',
        storeColor: '#E62E04',
        usdPrice: 29,
        url: 'https://www.aliexpress.com/wholesale?SearchText=Anker+20000mAh+Power+Bank',
      },
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 32,
        url: 'https://www.daraz.pk/catalog/?q=Anker%2020000mAh%20Power%20Bank',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 38,
        url: 'https://www.amazon.com/s?k=Anker+20000mAh+65W+Power+Bank',
      },
    ],
  },
  {
    id: 'cat-watch-xiaomi-s3',
    title: 'Xiaomi Watch S3 AMOLED Dual-Band GPS Smartwatch',
    brand: 'Xiaomi',
    category: 'watches',
    rating: 4.6,
    reviewCount: 1120,
    imageUrl: '/src/assets/images/cat_smartwatches_1795862998463.jpg',
    freshnessTier: 'new_minutes',
    originalUsdPrice: 149,
    isFlashSale: true,
    stores: [
      {
        storeName: 'AliExpress',
        storeShortCode: 'AE',
        storeColor: '#E62E04',
        usdPrice: 89,
        url: 'https://www.aliexpress.com/wholesale?SearchText=Xiaomi+Watch+S3',
      },
      {
        storeName: 'PriceOye',
        storeShortCode: 'PO',
        storeColor: '#0284C7',
        usdPrice: 95,
        url: 'https://priceoye.pk/search?q=Xiaomi%20Watch%20S3',
      },
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 99,
        url: 'https://www.daraz.pk/catalog/?q=Xiaomi%20Watch%20S3',
      },
    ],
  },
  {
    id: 'cat-sports-gym-dumbbell',
    title: 'Adjustable Cast Iron Dumbbell Home Gym Weight Set 20kg',
    brand: 'ProFit',
    category: 'sports',
    rating: 4.6,
    reviewCount: 1580,
    imageUrl: '/src/assets/images/prod_fashion_jacket_1795863637144.jpg',
    freshnessTier: 'new_hours',
    originalUsdPrice: 65,
    isFlashSale: true,
    stores: [
      {
        storeName: 'Alibaba',
        storeShortCode: 'AB',
        storeColor: '#FF6A00',
        usdPrice: 34,
        url: 'https://www.alibaba.com/trade/search?SearchText=Adjustable+Dumbbell+Set',
      },
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 39,
        url: 'https://www.daraz.pk/catalog/?q=Adjustable%20Dumbbell%20Set%2020kg',
      },
    ],
  },
  {
    id: 'cat-sports-yonex-racket',
    title: 'Yonex Astrox Graphite Pro Badminton Racket Set',
    brand: 'Yonex',
    category: 'sports',
    rating: 4.7,
    reviewCount: 1140,
    imageUrl: '/src/assets/images/prod_fashion_sneakers_1795863636772.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 69,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 44,
        url: 'https://www.daraz.pk/catalog/?q=Yonex%20Astrox%20Badminton%20Racket',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 54,
        url: 'https://www.amazon.com/s?k=Yonex+Astrox+Badminton+Racket',
      },
    ],
  },
  {
    id: 'cat-audio-jbl-tune',
    title: 'JBL Tune 770NC Adaptive Noise Cancelling Headphones',
    brand: 'JBL',
    category: 'electronics',
    rating: 4.6,
    reviewCount: 1750,
    imageUrl: '/src/assets/images/cat_headphones_1795862998496.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 129,
    isFlashSale: true,
    stores: [
      {
        storeName: 'PriceOye',
        storeShortCode: 'PO',
        storeColor: '#0284C7',
        usdPrice: 78,
        url: 'https://priceoye.pk/search?q=JBL%20Tune%20770NC',
      },
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 82,
        url: 'https://www.daraz.pk/catalog/?q=JBL%20Tune%20770NC',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 89,
        url: 'https://www.amazon.com/s?k=JBL+Tune+770NC',
      },
    ],
  },
  {
    id: 'cat-fashion-new-balance-574',
    title: 'New Balance 574 Core Classic Lifestyle Sneakers',
    brand: 'New Balance',
    category: 'fashion',
    rating: 4.7,
    reviewCount: 2910,
    imageUrl: '/src/assets/images/catalog_fashion_sneakers_1796120277801.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 99,
    stores: [
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 69,
        url: 'https://www.amazon.com/s?k=New+Balance+574+Core',
      },
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 74,
        url: 'https://www.daraz.pk/catalog/?q=New%20Balance%20574',
      },
    ],
  },
  {
    id: 'cat-home-philips-airfryer',
    title: 'Philips Essential Digital Air Fryer 4.1L Rapid Air',
    brand: 'Philips',
    category: 'home',
    rating: 4.8,
    reviewCount: 5120,
    imageUrl: '/src/assets/images/prod_air_fryer_1795863637026.jpg',
    freshnessTier: 'new_hours',
    originalUsdPrice: 149,
    isFlashSale: true,
    isTrending: true,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 92,
        url: 'https://www.daraz.pk/catalog/?q=Philips%20Air%20Fryer',
      },
      {
        storeName: 'Telemart',
        storeShortCode: 'TM',
        storeColor: '#1E3A8A',
        usdPrice: 99,
        url: 'https://www.telemart.pk/search?q=Philips%20Air%20Fryer',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 109,
        url: 'https://www.amazon.com/s?k=Philips+Essential+Air+Fryer',
      },
    ],
  },
  {
    id: 'cat-watch-casio-gshock',
    title: 'Casio G-Shock GA-2100 Carbon Core Guard Analog Watch',
    brand: 'Casio',
    category: 'watches',
    rating: 4.9,
    reviewCount: 4210,
    imageUrl: '/src/assets/images/catalog_smartwatches_1796120277628.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 110,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 82,
        url: 'https://www.daraz.pk/catalog/?q=Casio%20G-Shock%20GA-2100',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 89,
        url: 'https://www.amazon.com/s?k=Casio+G-Shock+GA-2100',
      },
    ],
  },
  {
    id: 'cat-elec-logitech-mx',
    title: 'Logitech MX Master 3S Wireless Performance Mouse',
    brand: 'Logitech',
    category: 'electronics',
    rating: 4.8,
    reviewCount: 4510,
    imageUrl: '/src/assets/images/prod_earbuds_pro_1795863635475.jpg',
    freshnessTier: 'catalog',
    originalUsdPrice: 109,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 79,
        url: 'https://www.daraz.pk/catalog/?q=Logitech%20MX%20Master%203S',
      },
      {
        storeName: 'Telemart',
        storeShortCode: 'TM',
        storeColor: '#1E3A8A',
        usdPrice: 84,
        url: 'https://www.telemart.pk/search?q=Logitech%20MX%20Master%203S',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 89,
        url: 'https://www.amazon.com/s?k=Logitech+MX+Master+3S',
      },
    ],
  },

  // --- Smartphones ---
  {
    id: 'cat-phone-redmi-note-13',
    title: 'Xiaomi Redmi Note 13 Pro 256GB AMOLED Smartphone',
    brand: 'Xiaomi',
    category: 'smartphones',
    rating: 4.7,
    reviewCount: 2150,
    imageUrl: '/src/assets/images/cat_smartphones_1795862998142.jpg',
    freshnessTier: 'new_minutes',
    originalUsdPrice: 299,
    isFlashSale: true,
    stores: [
      {
        storeName: 'PriceOye',
        storeShortCode: 'PO',
        storeColor: '#0284C7',
        usdPrice: 239,
        url: 'https://priceoye.pk/search?q=Redmi%20Note%2013%20Pro',
      },
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 249,
        url: 'https://www.daraz.pk/catalog/?q=Redmi%20Note%2013%20Pro',
      },
      {
        storeName: 'AliExpress',
        storeShortCode: 'AE',
        storeColor: '#E62E04',
        usdPrice: 254,
        url: 'https://www.aliexpress.com/wholesale?SearchText=Redmi+Note+13+Pro',
      },
    ],
  },
  {
    id: 'cat-phone-galaxy-a55',
    title: 'Samsung Galaxy A55 5G 8GB/256GB Super AMOLED',
    brand: 'Samsung',
    category: 'smartphones',
    rating: 4.7,
    reviewCount: 1640,
    imageUrl: '/src/assets/images/prod_samsung_galaxy_1795863635751.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 419,
    stores: [
      {
        storeName: 'PriceOye',
        storeShortCode: 'PO',
        storeColor: '#0284C7',
        usdPrice: 349,
        url: 'https://priceoye.pk/search?q=Samsung%20Galaxy%20A55',
      },
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 359,
        url: 'https://www.daraz.pk/catalog/?q=Samsung%20Galaxy%20A55',
      },
      {
        storeName: 'Telemart',
        storeShortCode: 'TM',
        storeColor: '#1E3A8A',
        usdPrice: 369,
        url: 'https://www.telemart.pk/search?q=Samsung%20Galaxy%20A55',
      },
    ],
  },
  {
    id: 'cat-phone-s24-ultra',
    title: 'Samsung Galaxy S24 Ultra 5G 256GB Titanium',
    brand: 'Samsung',
    category: 'smartphones',
    rating: 4.9,
    reviewCount: 3420,
    imageUrl: '/src/assets/images/prod_samsung_galaxy_1795863635751.jpg',
    freshnessTier: 'new_hours',
    originalUsdPrice: 1299,
    isTrending: true,
    stores: [
      {
        storeName: 'PriceOye',
        storeShortCode: 'PO',
        storeColor: '#0284C7',
        usdPrice: 1099,
        url: 'https://priceoye.pk/search?q=Samsung%20Galaxy%20S24%20Ultra',
        delivery: 'Express verified dispatch',
      },
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 1125,
        url: 'https://www.daraz.pk/catalog/?q=Samsung%20Galaxy%20S24%20Ultra',
        delivery: 'Official flagship mall',
      },
      {
        storeName: 'Telemart',
        storeShortCode: 'TM',
        storeColor: '#1E3A8A',
        usdPrice: 1149,
        url: 'https://www.telemart.pk/search?q=Samsung%20Galaxy%20S24%20Ultra',
        delivery: '1-year official warranty',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 1189,
        url: 'https://www.amazon.com/s?k=Samsung+Galaxy+S24+Ultra',
        delivery: 'Global shipping available',
      },
    ],
  },
  {
    id: 'cat-phone-iphone-15-pro',
    title: 'Apple iPhone 15 Pro Max 256GB Natural Titanium',
    brand: 'Apple',
    category: 'smartphones',
    rating: 4.9,
    reviewCount: 4890,
    imageUrl: '/src/assets/images/catalog_smartphones_1796120276306.jpg',
    freshnessTier: 'new_hours',
    originalUsdPrice: 1299,
    isTrending: true,
    stores: [
      {
        storeName: 'PriceOye',
        storeShortCode: 'PO',
        storeColor: '#0284C7',
        usdPrice: 1149,
        url: 'https://priceoye.pk/search?q=iPhone%2015%20Pro%20Max',
      },
      {
        storeName: 'Telemart',
        storeShortCode: 'TM',
        storeColor: '#1E3A8A',
        usdPrice: 1179,
        url: 'https://www.telemart.pk/search?q=iPhone%2015%20Pro%20Max',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 1199,
        url: 'https://www.amazon.com/s?k=iPhone+15+Pro+Max+256GB',
      },
    ],
  },
  {
    id: 'cat-phone-pixel-8',
    title: 'Google Pixel 8 Pro 128GB Unlocked 5G Smartphone',
    brand: 'Google',
    category: 'smartphones',
    rating: 4.8,
    reviewCount: 1320,
    imageUrl: '/src/assets/images/catalog_smartphones_1796120276306.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 899,
    stores: [
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 679,
        url: 'https://www.amazon.com/s?k=Google+Pixel+8+Pro',
      },
      {
        storeName: 'Telemart',
        storeShortCode: 'TM',
        storeColor: '#1E3A8A',
        usdPrice: 709,
        url: 'https://www.telemart.pk/search?q=Google%20Pixel%208%20Pro',
      },
    ],
  },
  {
    id: 'cat-phone-oneplus-12',
    title: 'OnePlus 12 5G Snapdragon 8 Gen 3 16GB/512GB',
    brand: 'OnePlus',
    category: 'smartphones',
    rating: 4.8,
    reviewCount: 980,
    imageUrl: '/src/assets/images/cat_smartphones_1795862998142.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 849,
    stores: [
      {
        storeName: 'AliExpress',
        storeShortCode: 'AE',
        storeColor: '#E62E04',
        usdPrice: 729,
        url: 'https://www.aliexpress.com/wholesale?SearchText=OnePlus+12+5G',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 769,
        url: 'https://www.amazon.com/s?k=OnePlus+12+5G',
      },
    ],
  },

  // --- Laptops ---
  {
    id: 'cat-laptop-lenovo-ideapad',
    title: 'Lenovo IdeaPad Slim 3 Ryzen 5 16GB 512GB Laptop',
    brand: 'Lenovo',
    category: 'laptops',
    rating: 4.5,
    reviewCount: 940,
    imageUrl: '/src/assets/images/cat_laptops_1795862997648.jpg',
    freshnessTier: 'catalog',
    originalUsdPrice: 549,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 439,
        url: 'https://www.daraz.pk/catalog/?q=Lenovo%20IdeaPad%20Slim%203',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 459,
        url: 'https://www.amazon.com/s?k=Lenovo+IdeaPad+Slim+3',
      },
    ],
  },
  {
    id: 'cat-laptop-hp-pavilion-15',
    title: 'HP Pavilion 15 Core i5 13th Gen 16GB RAM 512GB SSD',
    brand: 'HP',
    category: 'laptops',
    rating: 4.6,
    reviewCount: 1520,
    imageUrl: '/src/assets/images/cat_laptops_1795862997648.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 679,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 569,
        url: 'https://www.daraz.pk/catalog/?q=HP%20Pavilion%2015%20Laptop',
      },
      {
        storeName: 'Telemart',
        storeShortCode: 'TM',
        storeColor: '#1E3A8A',
        usdPrice: 589,
        url: 'https://www.telemart.pk/search?q=HP%20Pavilion%2015',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 609,
        url: 'https://www.amazon.com/s?k=HP+Pavilion+15+Laptop',
      },
    ],
  },
  {
    id: 'cat-laptop-macbook-air-m2',
    title: 'Apple MacBook Air 13.6" M2 Chip 8GB 256GB SSD',
    brand: 'Apple',
    category: 'laptops',
    rating: 4.9,
    reviewCount: 4110,
    imageUrl: '/src/assets/images/catalog_laptops_1796120276841.jpg',
    freshnessTier: 'new_hours',
    originalUsdPrice: 1099,
    isTrending: true,
    stores: [
      {
        storeName: 'PriceOye',
        storeShortCode: 'PO',
        storeColor: '#0284C7',
        usdPrice: 919,
        url: 'https://priceoye.pk/search?q=MacBook%20Air%20M2',
      },
      {
        storeName: 'Telemart',
        storeShortCode: 'TM',
        storeColor: '#1E3A8A',
        usdPrice: 945,
        url: 'https://www.telemart.pk/search?q=MacBook%20Air%20M2',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 959,
        url: 'https://www.amazon.com/s?k=MacBook+Air+M2',
      },
    ],
  },
  {
    id: 'cat-laptop-dell-xps-13',
    title: 'Dell XPS 13 Ultrabook OLED Core Ultra 7 16GB 512GB',
    brand: 'Dell',
    category: 'laptops',
    rating: 4.8,
    reviewCount: 1180,
    imageUrl: '/src/assets/images/catalog_laptops_1796120276841.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 1249,
    stores: [
      {
        storeName: 'Telemart',
        storeShortCode: 'TM',
        storeColor: '#1E3A8A',
        usdPrice: 1079,
        url: 'https://www.telemart.pk/search?q=Dell%20XPS%2013',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 1119,
        url: 'https://www.amazon.com/s?k=Dell+XPS+13+OLED',
      },
    ],
  },
  {
    id: 'cat-laptop-asus-rog-g16',
    title: 'ASUS ROG Strix G16 RTX 4060 165Hz Gaming Laptop',
    brand: 'ASUS',
    category: 'laptops',
    rating: 4.8,
    reviewCount: 1840,
    imageUrl: '/src/assets/images/prod_gaming_laptop_1795863635673.jpg',
    freshnessTier: 'new_hours',
    originalUsdPrice: 1399,
    isTrending: true,
    stores: [
      {
        storeName: 'Telemart',
        storeShortCode: 'TM',
        storeColor: '#1E3A8A',
        usdPrice: 1229,
        url: 'https://www.telemart.pk/search?q=ASUS%20ROG%20Strix%20G16',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 1259,
        url: 'https://www.amazon.com/s?k=ASUS+ROG+Strix+G16',
      },
    ],
  },
  {
    id: 'cat-laptop-acer-nitro',
    title: 'Acer Nitro V 15 Gaming Laptop RTX 4050 144Hz FHD',
    brand: 'Acer',
    category: 'laptops',
    rating: 4.6,
    reviewCount: 1290,
    imageUrl: '/src/assets/images/prod_gaming_laptop_1795863635673.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 849,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 729,
        url: 'https://www.daraz.pk/catalog/?q=Acer%20Nitro%20V%2015',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 749,
        url: 'https://www.amazon.com/s?k=Acer+Nitro+V+15',
      },
    ],
  },

  // --- Audio, Electronics, Watches, Fashion & Home ---
  {
    id: 'cat-audio-airpods-pro-2',
    title: 'Apple AirPods Pro (2nd Gen) USB-C MagSafe Case',
    brand: 'Apple',
    category: 'electronics',
    rating: 4.9,
    reviewCount: 6250,
    imageUrl: '/src/assets/images/prod_earbuds_pro_1795863635475.jpg',
    freshnessTier: 'new_minutes',
    originalUsdPrice: 249,
    isFlashSale: true,
    isTrending: true,
    stores: [
      {
        storeName: 'PriceOye',
        storeShortCode: 'PO',
        storeColor: '#0284C7',
        usdPrice: 185,
        url: 'https://priceoye.pk/search?q=AirPods%20Pro%202',
      },
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 192,
        url: 'https://www.daraz.pk/catalog/?q=AirPods%20Pro%202',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 199,
        url: 'https://www.amazon.com/s?k=AirPods+Pro+2nd+Generation',
      },
    ],
  },
  {
    id: 'cat-audio-sony-xm5',
    title: 'Sony WH-1000XM5 Wireless Noise Cancelling Headphones',
    brand: 'Sony',
    category: 'electronics',
    rating: 4.8,
    reviewCount: 3890,
    imageUrl: '/src/assets/images/cat_headphones_1795862998496.jpg',
    freshnessTier: 'new_hours',
    originalUsdPrice: 399,
    stores: [
      {
        storeName: 'Telemart',
        storeShortCode: 'TM',
        storeColor: '#1E3A8A',
        usdPrice: 315,
        url: 'https://www.telemart.pk/search?q=Sony%20WH-1000XM5',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 328,
        url: 'https://www.amazon.com/s?k=Sony+WH-1000XM5',
      },
    ],
  },
  {
    id: 'cat-elec-ipad-air',
    title: 'Apple iPad Air 11" M2 Wi-Fi 128GB Liquid Retina',
    brand: 'Apple',
    category: 'electronics',
    rating: 4.9,
    reviewCount: 2040,
    imageUrl: '/src/assets/images/catalog_laptops_1796120276841.jpg',
    freshnessTier: 'catalog',
    originalUsdPrice: 599,
    stores: [
      {
        storeName: 'PriceOye',
        storeShortCode: 'PO',
        storeColor: '#0284C7',
        usdPrice: 559,
        url: 'https://priceoye.pk/search?q=iPad%20Air%20M2',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 579,
        url: 'https://www.amazon.com/s?k=Apple+iPad+Air+M2',
      },
    ],
  },
  {
    id: 'cat-watch-apple-s9',
    title: 'Apple Watch Series 9 GPS 45mm Aluminum Smartwatch',
    brand: 'Apple',
    category: 'watches',
    rating: 4.8,
    reviewCount: 3120,
    imageUrl: '/src/assets/images/catalog_smartwatches_1796120277628.jpg',
    freshnessTier: 'new_hours',
    originalUsdPrice: 429,
    isTrending: true,
    stores: [
      {
        storeName: 'PriceOye',
        storeShortCode: 'PO',
        storeColor: '#0284C7',
        usdPrice: 359,
        url: 'https://priceoye.pk/search?q=Apple%20Watch%20Series%209',
      },
      {
        storeName: 'Telemart',
        storeShortCode: 'TM',
        storeColor: '#1E3A8A',
        usdPrice: 379,
        url: 'https://www.telemart.pk/search?q=Apple%20Watch%20Series%209',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 389,
        url: 'https://www.amazon.com/s?k=Apple+Watch+Series+9',
      },
    ],
  },
  {
    id: 'cat-watch-galaxy-6',
    title: 'Samsung Galaxy Watch 6 44mm Bluetooth Fitness Watch',
    brand: 'Samsung',
    category: 'watches',
    rating: 4.7,
    reviewCount: 1920,
    imageUrl: '/src/assets/images/cat_smartwatches_1795862998463.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 299,
    isFlashSale: true,
    stores: [
      {
        storeName: 'PriceOye',
        storeShortCode: 'PO',
        storeColor: '#0284C7',
        usdPrice: 199,
        url: 'https://priceoye.pk/search?q=Samsung%20Galaxy%20Watch%206',
      },
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 215,
        url: 'https://www.daraz.pk/catalog/?q=Samsung%20Galaxy%20Watch%206',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 229,
        url: 'https://www.amazon.com/s?k=Samsung+Galaxy+Watch+6',
      },
    ],
  },
  {
    id: 'cat-watch-garmin-265',
    title: 'Garmin Forerunner 265 AMOLED GPS Running Smartwatch',
    brand: 'Garmin',
    category: 'watches',
    rating: 4.8,
    reviewCount: 890,
    imageUrl: '/src/assets/images/catalog_smartwatches_1796120277628.jpg',
    freshnessTier: 'catalog',
    originalUsdPrice: 499,
    stores: [
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 439,
        url: 'https://www.amazon.com/s?k=Garmin+Forerunner+265',
      },
    ],
  },
  {
    id: 'cat-fashion-nike-air-max',
    title: 'Nike Air Max 270 Cushioned Running Sneakers',
    brand: 'Nike',
    category: 'fashion',
    rating: 4.8,
    reviewCount: 3250,
    imageUrl: '/src/assets/images/catalog_fashion_sneakers_1796120277801.jpg',
    freshnessTier: 'new_hours',
    originalUsdPrice: 160,
    isFlashSale: true,
    isTrending: true,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 118,
        url: 'https://www.daraz.pk/catalog/?q=Nike%20Air%20Max%20270',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 129,
        url: 'https://www.amazon.com/s?k=Nike+Air+Max+270',
      },
    ],
  },
  {
    id: 'cat-fashion-adidas-ultraboost',
    title: 'Adidas Ultraboost Light Running Shoes Men/Women',
    brand: 'Adidas',
    category: 'sports',
    rating: 4.7,
    reviewCount: 2440,
    imageUrl: '/src/assets/images/prod_fashion_sneakers_1795863636772.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 180,
    stores: [
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 115,
        url: 'https://www.daraz.pk/catalog/?q=Adidas%20Ultraboost%20Light',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 124,
        url: 'https://www.amazon.com/s?k=Adidas+Ultraboost+Light',
      },
    ],
  },
  {
    id: 'cat-fashion-north-face-jacket',
    title: 'The North Face Waterproof Windbreaker Outdoor Jacket',
    brand: 'The North Face',
    category: 'fashion',
    rating: 4.8,
    reviewCount: 1680,
    imageUrl: '/src/assets/images/prod_fashion_jacket_1795863637144.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 149,
    stores: [
      {
        storeName: 'AliExpress',
        storeShortCode: 'AE',
        storeColor: '#E62E04',
        usdPrice: 92,
        url: 'https://www.aliexpress.com/wholesale?SearchText=Waterproof+Outdoor+Windbreaker+Jacket',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 115,
        url: 'https://www.amazon.com/s?k=The+North+Face+Waterproof+Jacket',
      },
    ],
  },
  {
    id: 'cat-home-nespresso-vertuo',
    title: 'Nespresso Vertuo Pop Espresso & Coffee Maker',
    brand: 'Nespresso',
    category: 'home',
    rating: 4.7,
    reviewCount: 2890,
    imageUrl: '/src/assets/images/catalog_home_appliances_1796120278793.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 149,
    stores: [
      {
        storeName: 'Telemart',
        storeShortCode: 'TM',
        storeColor: '#1E3A8A',
        usdPrice: 119,
        url: 'https://www.telemart.pk/search?q=Nespresso%20Coffee%20Machine',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 125,
        url: 'https://www.amazon.com/s?k=Nespresso+Vertuo+Pop',
      },
    ],
  },
  {
    id: 'cat-home-xiaomi-robot-vacuum',
    title: 'Xiaomi Robot Vacuum S10 Smart Laser Navigation Mop',
    brand: 'Xiaomi',
    category: 'home',
    rating: 4.6,
    reviewCount: 1470,
    imageUrl: '/src/assets/images/catalog_home_appliances_1796120278793.jpg',
    freshnessTier: 'recent_days',
    originalUsdPrice: 289,
    isFlashSale: true,
    stores: [
      {
        storeName: 'AliExpress',
        storeShortCode: 'AE',
        storeColor: '#E62E04',
        usdPrice: 199,
        url: 'https://www.aliexpress.com/wholesale?SearchText=Xiaomi+Robot+Vacuum+S10',
      },
      {
        storeName: 'Daraz',
        storeShortCode: 'DZ',
        storeColor: '#F85606',
        usdPrice: 215,
        url: 'https://www.daraz.pk/catalog/?q=Xiaomi%20Robot%20Vacuum%20S10',
      },
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 235,
        url: 'https://www.amazon.com/s?k=Xiaomi+Robot+Vacuum+S10',
      },
    ],
  },
  {
    id: 'cat-home-dyson-v15',
    title: 'Dyson V15 Detect Cordless Stick Vacuum Cleaner',
    brand: 'Dyson',
    category: 'home',
    rating: 4.9,
    reviewCount: 2630,
    imageUrl: '/src/assets/images/cat_appliances_1795862998556.jpg',
    freshnessTier: 'catalog',
    originalUsdPrice: 749,
    stores: [
      {
        storeName: 'Amazon',
        storeShortCode: 'AZ',
        storeColor: '#FF9900',
        usdPrice: 629,
        url: 'https://www.amazon.com/s?k=Dyson+V15+Detect+Vacuum',
      },
      {
        storeName: 'Telemart',
        storeShortCode: 'TM',
        storeColor: '#1E3A8A',
        usdPrice: 669,
        url: 'https://www.telemart.pk/search?q=Dyson%20Cordless%20Vacuum',
      },
    ],
  },
];

function roundConverted(usdPrice: number, country: CountryInfo): number {
  const raw = usdPrice * country.rateFromUSD;
  if (country.rateFromUSD >= 20) {
    return Math.max(50, Math.round(raw / 10) * 10);
  }
  return Math.max(1, Math.round(raw * 100) / 100);
}

function hydrateCatalogProduct(
  seed: CatalogProductSeed,
  country: CountryInfo,
  seedIndex = 0
): ProductResult {
  const offers: StoreOffer[] = seed.stores.map((s) => {
    const localPrice = roundConverted(s.usdPrice, country);
    return {
      storeName: s.storeName,
      storeShortCode: s.storeShortCode,
      storeColor: s.storeColor,
      price: localPrice,
      formattedPrice: formatLocalPrice(
        localPrice,
        country.currency,
        country.currencySymbol
      ),
      url: s.url,
      delivery: s.delivery,
      isEstimated: false,
    };
  });

  offers.sort((a, b) => a.price - b.price);
  const best = offers[0];
  const convertedOriginal =
    seed.originalUsdPrice && seed.originalUsdPrice > seed.stores[0].usdPrice
      ? roundConverted(seed.originalUsdPrice, country)
      : undefined;

  const offsetMs =
    seed.freshnessTier === 'new_minutes'
      ? (6 + (seedIndex % 9)) * 60_000
      : seed.freshnessTier === 'new_hours'
        ? (65 + (seedIndex % 95)) * 60_000
        : seed.freshnessTier === 'recent_days'
          ? (3 * 24 + (seedIndex % 24)) * 3600_000 // ~3-4 days ago
          : (4 + (seedIndex % 4)) * 24 * 3600_000; // 4-7 days ago

  return enrichProductStoreComparisons(
    {
      id: `${seed.id}-${country.code}`,
      title: seed.title,
      brand: seed.brand,
      category: seed.category,
      rating: seed.rating,
      reviewCount: seed.reviewCount,
      imageUrl: seed.imageUrl,
      bestPrice: best.price,
      bestStore: best.storeName,
      formattedBestPrice: best.formattedPrice,
      originalPrice: convertedOriginal,
      formattedOriginalPrice:
        convertedOriginal && convertedOriginal > best.price
          ? formatLocalPrice(
              convertedOriginal,
              country.currency,
              country.currencySymbol
            )
          : undefined,
      isFlashSale: Boolean(seed.isFlashSale),
      offers,
      isTrending: seed.isTrending,
      freshnessTier: seed.freshnessTier,
      isNewListing:
        seed.freshnessTier === 'new_minutes' ||
        seed.freshnessTier === 'new_hours',
      listedAt: new Date(Date.now() - offsetMs).toISOString(),
    },
    country
  );
}

const QUERY_SYNONYM_CATEGORIES: Array<[RegExp, Exclude<CategoryId, 'all'>]> = [
  [/phone|mobile|iphone|samsung|galaxy|pixel|redmi|xiaomi|oneplus|5g/i, 'smartphones'],
  [/laptop|macbook|notebook|ultrabook|thinkpad|dell|hp|asus|acer/i, 'laptops'],
  [/earbud|airpod|headphone|speaker|audio|charger|power\s*bank|ipad|tablet|mouse/i, 'electronics'],
  [/watch|smartwatch|g-shock|casio|garmin/i, 'watches'],
  [/t[-\s]*shirt|tee\b|shirt|polo|hoodie|apparel|clothing|cloth|shoe|sneaker|jacket|fashion|nike|adidas|new\s*balance/i, 'fashion'],
  [/gym|dumbbell|badminton|racket|fitness|running|sport/i, 'sports'],
  [/fryer|coffee|espresso|vacuum|kitchen|home|dyson|philips|nespresso/i, 'home'],
];

export function getFallbackCatalogProducts(params: {
  country: CountryInfo;
  category?: CategoryId;
  query?: string;
  page?: number;
  pageSize?: number;
}): { products: ProductResult[]; hasMore: boolean } {
  const category = params.category ?? 'all';
  const cleanQuery = (params.query ?? '').trim();
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.max(6, params.pageSize ?? 16);

  let pool = CATALOG_SEEDS;
  if (category !== 'all') {
    pool = CATALOG_SEEDS.filter((item) => item.category === category);
  }

  let hydrated = pool.map((seed, idx) =>
    hydrateCatalogProduct(seed, params.country, idx)
  );

  if (cleanQuery) {
    const inferredCat = QUERY_SYNONYM_CATEGORIES.find(([rx]) =>
      rx.test(cleanQuery)
    )?.[1];

    const normalizedQuery = cleanQuery.toLowerCase().replace(/[-\s]+/g, ' ');
    const queryNoSpace = normalizedQuery.replace(/\s+/g, '');

    const scored = hydrated
      .map((prod) => {
        const titleLower = prod.title.toLowerCase();
        const titleNoSpace = titleLower.replace(/[-\s]+/g, '');
        const matchScore = scoreRelatedSearchMatch(prod.title, cleanQuery);
        const exactPhraseBoost =
          titleLower.includes(normalizedQuery) ||
          (queryNoSpace.length >= 4 && titleNoSpace.includes(queryNoSpace))
            ? 120
            : 0;
        const total = matchScore + exactPhraseBoost;
        return { prod, score: total };
      })
      .filter((entry) => entry.score > 0);

    if (scored.length > 0) {
      scored.sort((a, b) => b.score - a.score);
      hydrated = scored.map((entry) => entry.prod);
    } else if (inferredCat) {
      // Strictly match the inferred category ONLY — never leak unrelated smartphones into fashion/shirt searches
      hydrated = CATALOG_SEEDS.filter((s) => s.category === inferredCat).map(
        (s, idx) => hydrateCatalogProduct(s, params.country, idx)
      );
    } else {
      // Zero fallback matches -> return empty list instead of fake/unrelated phones
      return { products: [], hasMore: false };
    }
  } else {
    // Progressive price tiering on Home/Category:
    // Lowest-priced & newest deals first -> Mid-range deals -> Higher-priced flagship items
    hydrated.sort((a, b) => {
      const usdA = a.bestPrice / Math.max(0.01, params.country.rateFromUSD);
      const usdB = b.bestPrice / Math.max(0.01, params.country.rateFromUSD);
      const tierA = usdA <= 105 ? 0 : usdA <= 380 ? 1 : 2;
      const tierB = usdB <= 105 ? 0 : usdB <= 380 ? 1 : 2;
      if (tierA !== tierB) return tierA - tierB;
      const freshScore = (t?: string) =>
        t === 'new_minutes' ? 3 : t === 'new_hours' ? 2 : t === 'recent_days' ? 1 : 0;
      const fDiff = freshScore(b.freshnessTier) - freshScore(a.freshnessTier);
      if (tierA === 0 && fDiff !== 0 && Math.abs(usdA - usdB) < 25) return fDiff;
      return usdA - usdB;
    });
  }

  const start = (page - 1) * pageSize;
  const sliced = hydrated.slice(start, start + pageSize);
  const hasMore = start + pageSize < hydrated.length;

  return {
    products: sliced,
    hasMore,
  };
}

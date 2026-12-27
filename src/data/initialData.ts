import { Product, Category, Banner, Customer, Order, StoreSettings, Review, CustomerReviewImage, AboutPageSettings, DEFAULT_WELCOME_POPUP_SETTINGS } from '../types';
import { DEFAULT_EMAIL_TEMPLATES_MAP } from './emailTemplateDefaults';
import { DEFAULT_POLICIES } from './defaultPolicies';

export const DEFAULT_ABOUT_PAGE: AboutPageSettings = {
  sections: {
    hero: true,
    trustBar: true,
    story: true,
    whyChoose: true,
    steps: true,
    promise: true,
    cta: true,
  },

  heroBadge: 'ABOUT UNIQDROP',
  heroTitle: "Find What's Different.",
  heroHighlightText: "Love What's Yours.",
  heroSubtitle: 'UniqDrop is a home for trending gadgets, smart devices, gifts and home decor. Carefully picked, simply delivered.',
  heroBtnText: 'Explore Our Products',
  heroImage: '',

  trustItems: [
    { id: 'trust-1', icon: 'truck', label: 'Nationwide Delivery' },
    { id: 'trust-2', icon: 'cash', label: 'Cash on Delivery' },
    { id: 'trust-3', icon: 'shield', label: 'bKash & Nagad Accepted' },
    { id: 'trust-4', icon: 'support', label: 'Easy Support' },
  ],

  storyBadge: 'Our Story',
  storyTitle: 'A Little Different. A Lot More',
  storyHighlightText: 'Unique.',
  storyParagraph:
    'UniqDrop began with one simple idea: life feels better with a few unique things around you. There are plenty of products out there, but the good ones are hard to find. So we find them for you, from smart gadgets to thoughtful gifts and home decor.',
  storyImage: '',
  storyStats: [
    { id: 'stat-1', value: '100+', label: 'Products' },
    { id: 'stat-2', value: '1,000+', label: 'Happy Customers' },
    { id: 'stat-3', value: '64', label: 'Districts Covered' },
  ],

  whyChooseBadge: 'Why UniqDrop',
  whyChooseTitle: 'Why Choose',
  whyChooseHighlightText: 'UniqDrop?',
  features: [
    {
      id: 'feat-1',
      icon: 'shield',
      title: 'Quality Checked',
      subtitle: 'Every product is checked before it reaches you.',
    },
    {
      id: 'feat-2',
      icon: 'diamond',
      title: 'Unique Finds',
      subtitle: "Fresh, trending items you won't find everywhere.",
    },
    {
      id: 'feat-3',
      icon: 'truck',
      title: 'Nationwide Delivery',
      subtitle: 'Reliable delivery to every corner of Bangladesh.',
    },
    {
      id: 'feat-4',
      icon: 'support',
      title: 'Easy Support',
      subtitle: "Questions or problems? We're just a message away.",
    },
  ],

  stepsBadge: 'How It Works',
  stepsTitle: 'Three simple steps.',
  steps: [
    { id: 'step-1', title: 'Choose', subtitle: 'Find something you love.' },
    { id: 'step-2', title: 'Order', subtitle: 'Checkout in a few taps.' },
    { id: 'step-3', title: 'Receive', subtitle: 'We deliver to your door.' },
  ],

  promiseBadge: 'Our Promise',
  promiseTitle: 'Shopping You Can Feel Good About.',
  promiseDescription:
    "From choosing a product to opening your parcel, we keep every step simple, honest and reliable. If you ever need help, we're just a message away.",
  promiseItems: [
    'Carefully Selected Products',
    'Fair & Honest Prices',
    'Cash on Delivery',
  ],
  promiseIcon: '',

  ctaTitle: 'Ready to find something unique?',
  ctaSubtitle: 'Explore our latest gadgets, gifts and home decor.',
  ctaBtnText: 'Start Exploring',
};

export const initialSettings: StoreSettings = {
  aboutPage: DEFAULT_ABOUT_PAGE,
  legalPolicies: DEFAULT_POLICIES,
  storeName: 'UniqDrop',
  logoUrl: '',
  footerLogoUrl: '',
  footerDescription: "Bangladesh’s trusted destination for trending gadgets, smart home products, tech accessories, and unique gifts. Quality-verified, competitively priced, and delivered fast nationwide with Cash on Delivery.",
  paymentMethodsLogos: [
    { id: 'bkash', name: 'bKash', url: '/bkash.png' },
    { id: 'nagad', name: 'Nagad', url: '/nagad.png' },
    { id: 'rocket', name: 'Rocket', url: '/rocket.png' },
    { id: 'cards', name: 'Visa / Mastercard', url: 'built-in:cards' },
    { id: 'cod', name: 'Cash on Delivery', url: 'built-in:cod' },
  ],
  showPaymentMethods: true,
  showTopBar: true,
  phone: '+8801914575749',
  whatsapp: '+8801730655679',
  email: 'support@uniqdrop.com',
  address: 'Kazi Office, 27 Road, Tongi West, Gazipur - 1751, Bangladesh',
  shippingFeeInsideDhaka: 60,
  shippingFeeOutsideDhaka: 120,
  freeShippingThreshold: 3000,
  announcementText: '🎉 Welcome to UniqDrop! Fast Cash on Delivery across all Bangladesh | Extra 10% OFF with code UNIQ10',
  topbarMode: 'ticker',
  showBreakingNotice: true,
  breakingNoticeBadgeText: 'ব্রেকিং নিউজ',
  breakingNoticeBadgeGradient: 'linear-gradient(135deg, #ff2a6d 0%, #ff5e62 100%)',
  breakingNoticeIcon: '📢',
  breakingNoticeText: 'প্রি-অর্ডার চলছে — আগাম বুকিং দিন, সীমিত স্টক! সারা দেশে ক্যাশ অন ডেলিভারি',
  breakingNoticeSpeed: 'normal',
  breakingNoticePulseDot: true,
  breakingNoticeLink: '',
  breakingNoticeShowOnMobile: true,
  flashSaleEndTime: new Date(Date.now() + 86400000 * 2.5).toISOString(), // 2.5 days from now
  flashSaleActive: true,
  flashSaleBgGradient: 'linear-gradient(135deg, #0160FD 0%, #0052d4 50%, #002280 100%)',
  facebookUrl: 'https://facebook.com/uniqdrop.shop',
  instagramUrl: 'https://instagram.com/uniqdrop.shop',
  youtubeUrl: 'https://youtube.com/@uniqdrop',
  tiktokUrl: 'https://tiktok.com/@uniqdrop',
  primaryColor: '#0160FD',
  secondaryColor: '#1e293b',
  accentColor: '#10b981',
  dangerColor: '#e11d48',
  topbarBgColor: '#0052d4',
  topbarTextColor: '#ffffff',
  headerBgColor: '#ffffff',
  headerTextColor: '#0f172a',
  footerBgColor: '#0b1120',
  footerTextColor: '#cbd5e1',
  pageBgColor: '#f8fafc',
  cardBgColor: '#ffffff',
  borderColor: '#e2e8f0',
  textColor: '#0f172a',
  textMutedColor: '#64748b',
  advanceDeliveryAmount: 120,
  enableAdvanceDeliveryGlobally: false,
  advanceDeliveryInstruction: 'অর্ডার কনফার্ম করার জন্য বিকাশ/নগদে ডেলিভারি চার্জ অগ্রিম পরিশোধ করা বাধ্যতামূলক।',
  paymentSettings: {
    cod: {
      enabled: true,
      allowedZones: ['Inside Dhaka', 'Outside Dhaka'],
      minOrderAmount: 0,
      maxOrderAmount: 25000,
      requireAdvanceFee: false,
      advanceFeeAmount: 120,
    },
    bkash: {
      enabled: true,
      mode: 'manual',
      merchantNumber: '01914575749',
      accountType: 'personal',
      instruction: 'বিকাশ অ্যাপ অথবা *247# ডায়াল করে Send Money করুন। রেফারেন্সে আপনার ফোন নম্বর লিখুন এবং TrxID নিচে প্রদান করুন।',
      isSandbox: true,
      extraFeePercent: 0,
    },
    nagad: {
      enabled: true,
      mode: 'manual',
      merchantNumber: '01914575749',
      accountType: 'personal',
      instruction: 'নগদ অ্যাপ অথবা *167# ডায়াল করে Send Money করুন। TrxID ও প্রেরকের নম্বর দিন।',
      isSandbox: true,
      extraFeePercent: 0,
    },
    rocket: {
      enabled: false,
      merchantNumber: '01914575749',
      instruction: 'রকেট অ্যাপ বা *322# ডায়াল করে Send Money করুন।',
      extraFeePercent: 0,
    },
    sslcommerz: {
      enabled: false,
      storeId: '',
      storePassword: '',
      isSandbox: true,
      ipnUrl: 'https://uniqdrop.shop/api/payments/sslcommerz/ipn',
      extraFeePercent: 0,
    },
  },
  courierSettings: {
    defaultCourier: 'Steadfast',
    pickupAddress: {
      senderName: 'UniqDrop Logistics',
      senderPhone: '01914575749',
      pickupAddress: 'Kazi Office, 27 Road, Tongi West, Gazipur',
      pickupCity: 'Gazipur',
    },
    steadfast: {
      enabled: false,
      apiKey: '',
      secretKey: '',
      baseUrl: 'https://portal.packzy.com/api/v1',
      isSandbox: false,
    },
    pathao: {
      enabled: false,
      apiKey: '',
      apiSecret: '',
      clientId: '',
      clientSecret: '',
      username: '',
      password: '',
      storeId: '',
      baseUrl: '',
      isSandbox: false,
    },
    carrybee: {
      enabled: false,
      clientId: '',
      clientSecret: '',
      clientContext: '',
      storeId: '',
      baseUrl: '',
      isSandbox: false,
    },
    redx: {
      enabled: false,
      apiToken: '',
      pickupStoreId: '',
      baseUrl: '',
      isSandbox: false,
    },
  },
  trackingSettings: {
    metaPixel: {
      enabled: false,
      pixelId: '',
      testEventCode: '',
    },
    metaCapi: {
      enabled: false,
      pixelId: '',
      accessToken: '',
      testEventCode: '',
    },
    tiktokPixel: {
      enabled: false,
      pixelId: '',
      testEventCode: '',
    },
    googleAnalytics: {
      enabled: false,
      measurementId: '',
    },
    googleTagManager: {
      enabled: false,
      containerId: '',
    },
    customScripts: {
      headerScript: '',
      footerScript: '',
    },
  },
  marketingSettings: {
    smtp: {
      enabled: false,
      provider: 'smtp',
      apiKey: '',
      host: '',
      port: '' as any,
      encryption: 'starttls',
      user: '',
      pass: '',
      fromEmail: '',
      fromName: '',
      replyTo: '',
      adminEmail: '',
      secure: false,
    },
    sms: {
      provider: 'Greenweb',
      apiKey: '',
      senderId: 'UniqDrop',
      enabled: false,
      balance: 100,
    },
    telegram: {
      enabled: true,
      botToken: '',
      chatId: '',
      notifyOnOrder: true,
      notifyOnPayment: true,
      notifyOnLowStock: true,
      notifyOnFailedCourier: true,
      notifyOnNewReview: true,
      notifyOnFraudRisk: true,
      notifyOnCustomerRegistration: true,
    },
    emailTemplates: DEFAULT_EMAIL_TEMPLATES_MAP,
    smsTemplates: {
      orderPlaced: {
        enabled: true,
        body: 'UniqDrop: Order #{orderId} placed successfully! Total: Tk {totalAmount}. We are processing your order.',
      },
      orderConfirmed: {
        enabled: true,
        body: 'UniqDrop: Order #{orderId} confirmed! Total: Tk {totalAmount}. We are preparing your parcel for dispatch.',
      },
      orderConfirmation: {
        enabled: true,
        body: 'UniqDrop: Order #{orderId} placed successfully! Total: Tk {totalAmount}. We are processing your order.',
      },
    },
  },
  autoOffers: [
    {
      id: 'offer-1',
      title: 'Free Delivery on Orders above ৳3,000',
      type: 'free_shipping',
      minSpend: 3000,
      isActive: true,
    },
    {
      id: 'offer-2',
      title: '10% Instant Discount on Orders above ৳5,000',
      type: 'threshold_discount',
      minSpend: 5000,
      discountPercent: 10,
      isActive: false,
    },
  ],
  flashSales: [
    {
      id: 'flash-1',
      title: 'Weekend Mega Tech Flash Sale',
      productIds: ['prod-1788249810001', 'prod-1788343968147', 'prod-1788238127012'],
      discountPercent: 15,
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 86400000 * 2.5).toISOString(),
      isActive: true,
      bannerText: '⚡ Weekend Flash Sale: Up to 40% OFF On Premium Gadgets!',
    },
  ],
  reviewSettings: {
    autoApprove: false,
    requireVerifiedPurchase: false,
    profanityFilterEnabled: true,
    bannedWords: ['fake', 'scam', 'fraud', 'cheat', 'bastard', 'butpar', 'foul'],
  },
  welcomePopup: DEFAULT_WELCOME_POPUP_SETTINGS,
};

export const initialCategories: Category[] = [
  {
    "id": "cat-1",
    "name": "Smart Gadgets",
    "slug": "smart-gadgets",
    "iconName": "Watch",
    "description": "Trending smart watches, wireless earbuds, smart home tools & AI gadgets.",
    "image": "",
    "itemCount": 3,
    "displayOrder": 1,
    "isFeatured": true,
    "subcategories": [
      "Smart Watches",
      "Audio",
      "Wearables",
      "Smart Lighting"
    ]
  },
  {
    "id": "cat-2",
    "name": "Mobile Accessories",
    "slug": "mobile-accessories",
    "iconName": "Smartphone",
    "description": "Fast wireless chargers, camera lenses, stands, gimbals, & cables.",
    "image": "",
    "itemCount": 1,
    "displayOrder": 2,
    "isFeatured": true,
    "subcategories": [
      "Wireless Chargers",
      "Stands & Tripods",
      "Lens Attachments"
    ]
  },
  {
    "id": "cat-3",
    "name": "Lifestyle",
    "slug": "lifestyle",
    "iconName": "ShoppingBag",
    "description": "Anti-theft smart backpacks, minimalist wallets, sunglasses & belts.",
    "image": "",
    "itemCount": 3,
    "displayOrder": 3,
    "isFeatured": true,
    "subcategories": [
      "Smart Bags",
      "Wallets",
      "Eyewear"
    ]
  },
  {
    "id": "cat-4",
    "name": "Electronics & Audio",
    "slug": "electronics-audio",
    "iconName": "Headphones",
    "description": "High-fidelity Bluetooth speakers, power banks, desk lamps and chargers.",
    "image": "",
    "itemCount": 1,
    "displayOrder": 4,
    "isFeatured": true,
    "subcategories": [
      "Headphones",
      "Speakers",
      "Power Banks",
      "Mics"
    ]
  },
  {
    "id": "cat-5",
    "name": "Home Decor",
    "slug": "home-decor",
    "iconName": "Lamp",
    "description": "Ambient LED lights, aesthetic room decor, aroma diffusers, and modern living accessories.",
    "image": "",
    "itemCount": 3,
    "displayOrder": 5,
    "isFeatured": true,
    "subcategories": [
      "Ambient Lighting",
      "Wall Decor",
      "Aroma Diffusers",
      "Desk Accessories",
      "Clocks & Displays"
    ]
  },
  {
    "id": "cat-6",
    "name": "Gift Items",
    "slug": "gift-items",
    "iconName": "Gift",
    "description": "Unique surprise gifts, novelty gadgets, couple presents, and memorable celebration finds.",
    "image": "",
    "itemCount": 0,
    "displayOrder": 6,
    "isFeatured": true,
    "subcategories": [
      "Novelty Gadgets",
      "Couple Gifts",
      "Festive Specials",
      "Surprise Boxes",
      "Custom Keychains"
    ]
  },
  {
    "id": "cat-7",
    "name": "Kids Zone",
    "slug": "kids-zone",
    "iconName": "Baby",
    "description": "Educational STEM toys, interactive gadgets, creative games, and fun learning kits for kids.",
    "image": "",
    "itemCount": 0,
    "displayOrder": 7,
    "isFeatured": true,
    "subcategories": [
      "Educational STEM Toys",
      "RC Cars & Drones",
      "Building Blocks",
      "Interactive Plushies",
      "Kids Gadgets"
    ]
  },
  {
    "id": "cat-8",
    "name": "Kitchen Accessories",
    "slug": "kitchen-accessories",
    "iconName": "Crown",
    "description": "Everyday premium essentials, smart travel gear, personal organizers, and modern lifestyle tools.",
    "image": "",
    "itemCount": 0,
    "displayOrder": 8,
    "isFeatured": true,
    "subcategories": []
  },
  {
    "id": "cat-1794152683390",
    "name": "baby shop",
    "slug": "baby-shop",
    "iconName": "Layers",
    "description": "",
    "image": "",
    "itemCount": 0,
    "displayOrder": 9,
    "isFeatured": true,
    "subcategories": []
  }
];

export const initialProducts: Product[] = [
  {
    "id": "prod-1788249810001",
    "name": "3D Crystal Night Light with Wooden Base",
    "slug": "3d-crystal-night-light-with-wooden-base",
    "category": "Home Decor",
    "sku": "UD-HOME-003",
    "regularPrice": 699,
    "salePrice": 599,
    "discountPercentage": 14,
    "stockQuantity": 22,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788249486/uniqdrop_products/ozusrtku44s9alyaex5v.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788249495/uniqdrop_products/jgl9bh5eppyzw5ep4w4u.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788249494/uniqdrop_products/rkfdooqebykif3hgy7fy.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788249495/uniqdrop_products/orgkatrr0sqoddhzq3wu.webp"
    ],
    "shortDescription": "",
    "fullDescription": "<h3>✨ 3D Crystal Night Light with Wooden Base</h3><p>একটি স্বচ্ছ crystal ball-এর ভেতরে ফুটে ওঠা অসাধারণ 3D design—এই 3D Crystal Night Light আপনার ঘরে যোগ করবে soft glow, aesthetic beauty এবং একটি unique decorative vibe। Crystal-এর ভেতরের detailed engraving আলো জ্বালানোর পর আরও সুন্দরভাবে ফুটে ওঠে, আর elegant wooden base পুরো design-টিকে দেয় একটি warm ও premium look।</p><p><br></p><p>Soft light এবং eye-catching 3D crystal design-এর কারণে এটি bedroom, bedside table, study desk কিংবা living space-এ decorative light হিসেবে দারুণ মানিয়ে যায়। একইসাথে unique ও elegant appearance-এর জন্য birthday, anniversary, special occasion কিংবা প্রিয়জনকে দেওয়ার জন্যও এটি হতে পারে একটি সুন্দর ও memorable gift choice।</p><p><br></p><h4>❤️ Suitable For</h4><p></p><ul><li>Bedroom &amp; Bedside Table</li><li>Living Room Decoration</li><li>Study &amp; Work Desk</li><li>Office &amp; Workspace</li><li>Aesthetic &amp; Cozy Decor</li><li>Birthday &amp; Anniversary Gift</li><li>Space &amp; Galaxy Lovers</li></ul><p></p><p><br></p><h4>📦 What's Included</h4><p></p><ul><li>1 x 3D Crystal Night Light</li><li>1 x Wooden Base</li></ul><p></p><p><br></p><h4>❤️ Why You'll Love It?</h4><p>সাধারণ night light-এর তুলনায় এই 3D Crystal Night Light-এর সবচেয়ে আকর্ষণীয় দিক হলো এর crystal-এর ভেতরের detailed 3D design। আলো জ্বালানোর পর design-টি আরও সুন্দরভাবে ফুটে উঠে ঘরে তৈরি করে একটি magical ও aesthetic atmosphere। তার সাথে elegant wooden base এটিকে দেয় আরও warm, premium এবং stylish appearance।</p><p><br></p><p>Bedroom, bedside table বা study desk সাজানোর জন্য যেমন perfect, তেমনি unique কিছু পছন্দ করেন এমন প্রিয়জনকে gift করার জন্যও এটি হতে পারে একটি beautiful and memorable choice।</p><p><br></p><h4>🛍️ Delivery &amp; Trust</h4><p><span style=\"background-color: rgb(254, 240, 138);\"><b>✨ Available now at UniqDrop Bangladesh.</b></span> সারা বাংলাদেশে ফাস্ট ক্যাশ অন ডেলিভারি এবং ১০০% অথেনটিক কোয়ালিটি নিশ্চয়তা।</p>",
    "features": [
      "3D Crystal Engraved Design",
      "Soft & Warm LED Glow",
      "Elegant Wooden Base",
      "Premium Aesthetic Decor"
    ],
    "specifications": [
      {
        "key": "Product Type",
        "value": "Crystal Night Light"
      },
      {
        "key": "Material",
        "value": "Crystal & Wood"
      },
      {
        "key": "Light Type",
        "value": "LED"
      },
      {
        "key": "Design",
        "value": "3D Engraved"
      },
      {
        "key": "Base",
        "value": "Wooden Base"
      },
      {
        "key": "Usage",
        "value": "Home Decor & Night Light"
      }
    ],
    "variants": [
      {
        "id": "var-1788253699344-9j2j",
        "sku": "UD-HOME-003-V1",
        "name": "Prince Guardian",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788249486/uniqdrop_products/ozusrtku44s9alyaex5v.webp",
        "price": 599,
        "regularPrice": 699,
        "stockQuantity": 20
      },
      {
        "id": "var-1788253779288-60qw",
        "sku": "UD-HOME-003-V2",
        "name": "Moon",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788249495/uniqdrop_products/jgl9bh5eppyzw5ep4w4u.webp",
        "price": 599,
        "regularPrice": 699,
        "stockQuantity": 2
      },
      {
        "id": "var-1788253793932-gwx6",
        "sku": "UD-HOME-003-V3",
        "name": "Jellyfish",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788249494/uniqdrop_products/rkfdooqebykif3hgy7fy.webp",
        "price": 599,
        "regularPrice": 699,
        "stockQuantity": 3
      },
      {
        "id": "var-1788253808067-p4or",
        "sku": "UD-HOME-003-V4",
        "name": "Birthday",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788249495/uniqdrop_products/orgkatrr0sqoddhzq3wu.webp",
        "price": 599,
        "regularPrice": 699,
        "stockQuantity": 2
      }
    ],
    "variations": [
      {
        "id": "var-1788253699344-9j2j",
        "sku": "UD-HOME-003-V1",
        "name": "Prince Guardian",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788249486/uniqdrop_products/ozusrtku44s9alyaex5v.webp",
        "price": 599,
        "regularPrice": 699,
        "stockQuantity": 20
      },
      {
        "id": "var-1788253779288-60qw",
        "sku": "UD-HOME-003-V2",
        "name": "Moon",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788249495/uniqdrop_products/jgl9bh5eppyzw5ep4w4u.webp",
        "price": 599,
        "regularPrice": 699,
        "stockQuantity": 2
      },
      {
        "id": "var-1788253793932-gwx6",
        "sku": "UD-HOME-003-V3",
        "name": "Jellyfish",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788249494/uniqdrop_products/rkfdooqebykif3hgy7fy.webp",
        "price": 599,
        "regularPrice": 699,
        "stockQuantity": 3
      },
      {
        "id": "var-1788253808067-p4or",
        "sku": "UD-HOME-003-V4",
        "name": "Birthday",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788249495/uniqdrop_products/orgkatrr0sqoddhzq3wu.webp",
        "price": 599,
        "regularPrice": 699,
        "stockQuantity": 2
      }
    ],
    "colors": [],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": true,
    "isBestSeller": false,
    "isFeatured": false,
    "isFlashSale": true,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 0,
    "tags": [
      "3D Crystal Night Light",
      "Crystal Night Lamp",
      "Wooden Base Night Light",
      "3D Crystal Lamp",
      "Aesthetic Night Light",
      "Home Decor Lamp",
      "Table Lamp",
      "Gift for Loved Ones",
      "Unique Gift Item",
      "Room Decoration Light",
      "UniqDrop Bangladesh"
    ],
    "seoKeywords": [],
    "displayOrder": 2,
    "createdAt": "2026-09-01T08:03:31.053775+00:00",
    "updatedAt": "2026-11-09T10:13:30.331+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1788343968147",
    "name": "Foldable Mini Pocket Comb with Mirror",
    "slug": "foldable-mini-pocket-comb-with-mirror",
    "category": "Lifestyle",
    "sku": "UD-GIF-007",
    "regularPrice": 350,
    "salePrice": 250,
    "discountPercentage": 29,
    "stockQuantity": 101,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788343157/uniqdrop_products/z61ucyhzak1kov28oo3n.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788343161/uniqdrop_products/dh7ujaq20v0uayp3plr6.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788343164/uniqdrop_products/ayqvzp05ipxwslvdu6g8.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1794249520/uniqdrop_products/jpnap1qmjys77gsbn2bu.jpg"
    ],
    "shortDescription": "",
    "fullDescription": "<h4>✨ Foldable Mini Pocket Comb with Mirror</h4>\n<p data-start=\"42\" data-end=\"318\">ছোট, stylish আর everyday use-এর জন্য দারুণ practical—এই <span data-start=\"98\" data-end=\"128\">Portable Folding Mini Comb</span> হতে পারে মেয়েদের handbag বা purse-এর perfect companion। Compact folding design-এর কারণে এটি খুব সহজেই ব্যাগ, পকেট বা ছোট pouch-এ রাখা যায় এবং যেকোনো সময়, যেকোনো জায়গায় চুল গুছিয়ে নেওয়া যায়।</p>\n<p data-start=\"320\" data-end=\"546\">সবচেয়ে আকর্ষণীয় বিষয় হলো, এর সঙ্গে রয়েছে <span data-start=\"361\" data-end=\"380\">built-in mirror</span>, তাই চুল আঁচড়ানোর পাশাপাশি নিজের look-ও মুহূর্তেই check করে নিতে পারবেন। Cute design এটিকে শুধু একটি comb নয়, বরং একটি stylish personal accessory হিসেবেও তৈরি করেছে।</p><p data-start=\"320\" data-end=\"546\"><br></p><h4>Perfect For</h4><ul data-start=\"927\" data-end=\"1039\">\n<li data-section-id=\"kyl0so\" data-start=\"927\" data-end=\"944\">\nHandbag &amp; Purse\n</li>\n<li data-section-id=\"1qo6osq\" data-start=\"945\" data-end=\"966\">\nOffice &amp; University\n</li>\n<li data-section-id=\"1asp71p\" data-start=\"967\" data-end=\"989\">\nTravel &amp; Outdoor Use</li>\n</ul><p><br></p><h4>What's Included</h4><p>\n</p><ul data-start=\"21\" data-end=\"172\" data-is-last-node=\"\" data-is-only-node=\"\">\n<li data-section-id=\"1uw8m3g\" data-start=\"21\" data-end=\"57\">\n1 × <span data-start=\"27\" data-end=\"57\" style=\"\">Portable Folding Mini Comb</span>\n</li>\n<li data-section-id=\"x0pegr\" data-start=\"58\" data-end=\"83\">\n1 × <span data-start=\"64\" data-end=\"83\">Built-in Mirror</span>\n</li>\n<li data-section-id=\"1mv1wy3\" data-start=\"84\" data-end=\"133\">\n1 × <span data-start=\"90\" data-end=\"113\" style=\"\">Bow or Lamb Sticker</span></li></ul><p><br></p><h4>Why Choose It?</h4><p data-start=\"320\" data-end=\"546\">\n\n\n\n\n</p><p data-start=\"1061\" data-end=\"1300\" data-is-last-node=\"\" data-is-only-node=\"\">একটি ছোট্ট comb, কিন্তু প্রয়োজনের সময় অনেক বড় সুবিধা—<strong data-start=\"1114\" data-end=\"1131\">comb + mirror</strong> একসাথে থাকায় আলাদা mirror বহন করার প্রয়োজন নেই। এর cute, compact এবং customizable design এটিকে মেয়েদের জন্য একটি <strong data-start=\"1245\" data-end=\"1288\">useful, stylish &amp; gift-worthy accessory</strong> করে তুলেছে।</p>",
    "features": [
      "Portable Folding Design",
      "Built-in Mirror"
    ],
    "specifications": [
      {
        "key": "Product Type",
        "value": "Portable Folding Mini Comb"
      },
      {
        "key": "Design",
        "value": "Foldable & Compact"
      },
      {
        "key": "Mirror",
        "value": "Built-in Mirror"
      },
      {
        "key": "Material",
        "value": "Durable Plastic"
      },
      {
        "key": "Portability",
        "value": "Easy to Carry"
      },
      {
        "key": "Usage",
        "value": "Hair Grooming & Quick Touch-Ups"
      },
      {
        "key": "Customization",
        "value": "Choose Your Preferred Sticker"
      }
    ],
    "variants": [
      {
        "id": "var-1788343877628-c2e6",
        "sku": "UD-GIF-005-V1",
        "name": "Bow",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788343157/uniqdrop_products/z61ucyhzak1kov28oo3n.webp",
        "price": 250,
        "regularPrice": 350,
        "stockQuantity": 42
      },
      {
        "id": "var-1788343906443-hk1g",
        "sku": "UD-GIF-005-V2",
        "name": "Lamb",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788343161/uniqdrop_products/dh7ujaq20v0uayp3plr6.webp",
        "price": 250,
        "regularPrice": 350,
        "stockQuantity": 40
      },
      {
        "id": "var-1788343929233-gy34",
        "sku": "UD-GIF-005-V3",
        "name": "Without Sticker",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788343164/uniqdrop_products/ayqvzp05ipxwslvdu6g8.webp",
        "price": 250,
        "regularPrice": 350,
        "stockQuantity": 20
      }
    ],
    "variations": [
      {
        "id": "var-1788343877628-c2e6",
        "sku": "UD-GIF-005-V1",
        "name": "Bow",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788343157/uniqdrop_products/z61ucyhzak1kov28oo3n.webp",
        "price": 250,
        "regularPrice": 350,
        "stockQuantity": 42
      },
      {
        "id": "var-1788343906443-hk1g",
        "sku": "UD-GIF-005-V2",
        "name": "Lamb",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788343161/uniqdrop_products/dh7ujaq20v0uayp3plr6.webp",
        "price": 250,
        "regularPrice": 350,
        "stockQuantity": 40
      },
      {
        "id": "var-1788343929233-gy34",
        "sku": "UD-GIF-005-V3",
        "name": "Without Sticker",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788343164/uniqdrop_products/ayqvzp05ipxwslvdu6g8.webp",
        "price": 250,
        "regularPrice": 350,
        "stockQuantity": 20
      }
    ],
    "colors": [
      "green",
      "pink",
      "blue",
      "yellow",
      "red"
    ],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": true,
    "isBestSeller": false,
    "isFeatured": false,
    "isFlashSale": true,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 120,
    "tags": [
      "portable mini comb",
      "folding comb",
      "mini folding comb",
      "pocket comb",
      "travel comb",
      "comb with mirror",
      "folding hair comb",
      "portable hair brush",
      "mini hair brush",
      "girls hair comb",
      "women hair comb",
      "cute hair comb",
      "stylish comb",
      "compact comb",
      "handbag comb",
      "purse comb",
      "travel hair accessory",
      "hair grooming tool",
      "cute gift for girls",
      "ladies accessories",
      "মেয়েদের চিরুনি",
      "পোর্টেবল চিরুনি",
      "মিনি চিরুনি",
      "আয়নাসহ চিরুনি"
    ],
    "seoKeywords": [],
    "displayOrder": 3,
    "createdAt": "2026-09-02T10:12:50.392452+00:00",
    "updatedAt": "2026-11-09T19:16:59.448+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1788238127012",
    "name": "Glass Cover Sunflower Night Light with Gift Bag",
    "slug": "glass-cover-sunflower-night-light",
    "category": "Home Decor",
    "sku": "UD-HOME-002",
    "regularPrice": 999,
    "salePrice": 799,
    "discountPercentage": 20,
    "stockQuantity": 16,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788238124/uniqdrop/zenyriuoxpdrowjxoxg0.png",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788238125/uniqdrop/amhy6w23gqnbyjlxxira.png",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788238126/uniqdrop/pd66mug8mgygmpyq3onq.png"
    ],
    "shortDescription": "",
    "fullDescription": "<h3 style=\"font-size: 18px; font-weight: 700; margin-block: 8px; line-height: 1.55556; --tw-font-weight: 700; color: oklch(0.208 0.042 265.755);\">🌻Glass Cover Sunflower Night Light&nbsp;with Gift Bag</h3><p data-start=\"327\" data-end=\"659\" class=\"\" style=\"margin-block: 6px;\">একটি ছোট্ট glass dome-এর ভেতর ফুটে থাকা সূর্যমুখীর মতো উজ্জ্বল ফুল—রাতের অন্ধকারে এই <span data-start=\"412\" data-end=\"437\" style=\"--tw-font-weight: 700; color: oklch(0.208 0.042 265.755);\">Sunflower Night Light</span> আপনার ঘরে তৈরি করবে উষ্ণ, শান্ত ও মায়াবী পরিবেশ। সুন্দর floral design, transparent glass cover এবং elegant base-এর combination এটিকে শুধু একটি night light নয়, বরং একটি আকর্ষণীয় <span data-start=\"615\" data-end=\"635\" style=\"--tw-font-weight: 700; color: oklch(0.208 0.042 265.755);\">decorative piece</span> হিসেবেও আলাদা করে তোলে।</p><p data-start=\"661\" data-end=\"908\" style=\"margin-block: 6px;\">Soft warm light-এর কারণে bedroom, bedside table বা living space-এ এটি দারুণ aesthetic look তৈরি করে। পাশাপাশি premium gift bag সহ দেওয়ায় জন্মদিন, anniversary, special occasion কিংবা প্রিয়জনকে উপহার দেওয়ার জন্যও এটি একটি সুন্দর ও thoughtful choice।<br></p><p data-start=\"661\" data-end=\"908\" style=\"margin-block: 6px;\"><br></p><h4 style=\"font-size: 16px; font-weight: 700; margin-block: 6px; line-height: 1.5; --tw-font-weight: 700; color: oklch(0.208 0.042 265.755);\">❤️Suitable For</h4><ul data-start=\"1376\" data-end=\"1548\" style=\"padding: 0px 0px 0px 20px; margin-block: 8px;\"><li data-section-id=\"zybljo\" data-start=\"1376\" data-end=\"1401\" style=\"margin-block: 2px;\">Bedroom &amp; Bedside Table</li><li data-section-id=\"92veva\" data-start=\"1402\" data-end=\"1426\" style=\"margin-block: 2px;\">Living Room Decoration</li><li data-section-id=\"u6wsex\" data-start=\"1427\" data-end=\"1446\" style=\"margin-block: 2px;\">Study &amp; Work Desk</li><li data-section-id=\"1m294gb\" data-start=\"1447\" data-end=\"1467\" style=\"margin-block: 2px;\">Office &amp; Workspace</li><li data-section-id=\"fsiinz\" data-start=\"1468\" data-end=\"1491\" style=\"margin-block: 2px;\">Romantic &amp; Cosy Decor</li><li data-section-id=\"1m4y6kb\" data-start=\"1492\" data-end=\"1521\" style=\"margin-block: 2px;\">Birthday &amp; Anniversary Gift</li></ul><p><br></p><h4 style=\"font-size: 16px; font-weight: 700; margin-block: 6px; line-height: 1.5; --tw-font-weight: 700; color: oklch(0.208 0.042 265.755);\">What's Included</h4><ul data-start=\"1571\" data-end=\"1647\" style=\"padding: 0px 0px 0px 20px; margin-block: 8px;\"><li data-section-id=\"12nq0ee\" data-start=\"1571\" data-end=\"1610\" style=\"margin-block: 2px;\">1 x Glass Cover Sunflower Night Light</li><li data-section-id=\"68bxn1\" data-start=\"1625\" data-end=\"1647\" style=\"margin-block: 2px;\">1 x Premium Gift Bag\n</li><li data-section-id=\"12nq0ee\" data-start=\"1571\" data-end=\"1610\" style=\"margin-block: 2px; --tw-space-y-reverse: 0;\">1 x Battery</li></ul><p><br></p><h4 style=\"font-size: 16px; font-weight: 700; margin-block: 6px; line-height: 1.5; --tw-font-weight: 700; color: oklch(0.208 0.042 265.755);\">🥰কেন এটি কেনা উচিত?</h4><p data-start=\"1673\" data-end=\"2012\" data-is-last-node=\"\" data-is-only-node=\"\" style=\"margin-block: 6px;\">সাধারণ ফুলের তোড়া কিছুদিন পর সৌন্দর্য হারায়, কিন্তু এই <span data-start=\"1728\" data-end=\"1753\" style=\"--tw-font-weight: 700; color: oklch(0.208 0.042 265.755);\">Sunflower Night Light</span> দীর্ঘদিন আপনার ঘরের সৌন্দর্যের অংশ হয়ে থাকতে পারে। এর warm glow এবং elegant glass design যেকোনো space-কে আরও সুন্দর ও cozy করে তোলে। আর <span data-start=\"1890\" data-end=\"1929\" style=\"--tw-font-weight: 700; color: oklch(0.208 0.042 265.755);\">premium gift bag ও battery included</span> থাকায় এটি নিজের জন্য যেমন সুন্দর, তেমনি প্রিয়জনকে দেওয়ার জন্যও একদম ready-to-gift।<br></p><p data-start=\"1673\" data-end=\"2012\" data-is-last-node=\"\" data-is-only-node=\"\" style=\"margin-block: 6px;\"><br></p><h4 style=\"font-size: 16px; font-weight: 700; margin-block: 6px; line-height: 1.5; --tw-font-weight: 700; color: oklch(0.208 0.042 265.755);\">🛍️ Delivery &amp; Trust</h4><p style=\"margin-block: 6px;\"><span style=\"background-color: rgb(254, 240, 138);\"><span style=\"font-weight: 700; --tw-font-weight: 700; color: oklch(0.208 0.042 265.755);\">✨ Available now at UniqDrop Bangladesh.</span></span> সারা বাংলাদেশে ফাস্ট ক্যাশ অন ডেলিভারি এবং ১০০% অথেনটিক কোয়ালিটি নিশ্চয়তা।</p><p data-start=\"1673\" data-end=\"2012\" data-is-last-node=\"\" data-is-only-node=\"\" style=\"margin-block: 6px;\"></p>",
    "features": [
      "Elegant Sunflower Design",
      "Warm LED Glow",
      "Premium Glass Cover",
      "Compact & Stylish"
    ],
    "specifications": [
      {
        "key": "Product Type",
        "value": "Sunflower Night Light"
      },
      {
        "key": "Origin",
        "value": "Imported"
      },
      {
        "key": "Design",
        "value": "Sunflower Floral Design"
      },
      {
        "key": "Light Type & Color",
        "value": "LED, Warm White"
      },
      {
        "key": "Base",
        "value": "Wooden-Style Base"
      },
      {
        "key": "Battery",
        "value": "Pencil Battery"
      }
    ],
    "variants": [],
    "variations": [],
    "colors": [
      "Yellow"
    ],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": true,
    "isBestSeller": false,
    "isFeatured": false,
    "isFlashSale": true,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 0,
    "tags": [
      "Glass Cover Sunflower Night Light",
      "Sunflower LED Night Light",
      "Flower Night Lamp",
      "Decorative Night Light",
      "Aesthetic Room Decor",
      "Unique Gift Item Bangladesh"
    ],
    "seoKeywords": [],
    "displayOrder": 3,
    "createdAt": "2026-09-01T04:48:48.040393+00:00",
    "updatedAt": "2026-11-09T10:13:30.331+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1794116582430",
    "name": "Popular European and American style colorful",
    "slug": "popular-european-and-american-style-colorful",
    "category": "Lifestyle",
    "sku": "UD-HOME-006",
    "regularPrice": 888,
    "salePrice": 777,
    "discountPercentage": 13,
    "stockQuantity": 67,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1794116502/uniqdrop_products/eklheooa9hdgrkhknf60.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1794116507/uniqdrop_products/j2r7pi60bseifjowcpuu.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1794116512/uniqdrop_products/tkh12hxxxf7mlbaj9prb.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1794116516/uniqdrop_products/wrik7zoha86auv1wp1vs.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1794116520/uniqdrop_products/ijvyryern5je0okdvjj7.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1794116524/uniqdrop_products/qucnossrfjmpfz2ms7z7.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1794116528/uniqdrop_products/ivo7gw22mtkynkf1jb0b.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1794116531/uniqdrop_products/zawb1vjmci2hzbnasbrr.webp"
    ],
    "shortDescription": "<ul data-spread=\"false\" data-pm-slice=\"3 3 []\"><li><p>Convenient to use with compatible USB power sources.</p></li><li><p>Designed for a peaceful environment.</p></li></ul>",
    "fullDescription": "<h1 data-pm-slice=\"1 1 []\">Portable Mini Air Humidifier with LED Light</h1><p>Bring comfort and freshness to your personal space with this <strong>Portable Mini Air Humidifier</strong>. Designed with a compact body and a stylish LED light, it adds both functionality and a modern touch to your room.<br><br></p><p data-pm-slice=\"1 1 []\">আপনার ঘরকে আরও আরামদায়ক ও সুন্দর করে তুলতে নিয়ে আসুন <strong>Portable Mini Air Humidifier</strong>। ছোট ও আকর্ষণীয় ডিজাইনের এই ডিভাইসটি আপনার বেডরুম, অফিস কিংবা ডেস্কের জন্য দারুণ উপযোগী।<br><br></p><h2>Key Features</h2><ul data-spread=\"false\"><li><p><strong>Compact &amp; Portable:</strong> Easy to carry and perfect for desks, bedrooms, and offices.</p></li><li><p><strong>Fine Mist Technology:</strong> Helps maintain comfortable air moisture.</p></li><li><p><strong>Colorful LED Light:</strong> Creates a relaxing atmosphere, especially at night.</p></li><li><p><strong>USB Powered:</strong> Convenient to use with compatible USB power sources.</p></li><li><p><strong>Quiet Operation:</strong> Designed for a peaceful environment.</p></li></ul><h2>Product Specifications</h2><table><tbody><tr><th>Feature</th><th>Details</th></tr><tr><td>Product Type</td><td>Mini Air Humidifier</td></tr><tr><td>Power Source</td><td>USB</td></tr><tr><td>Lighting</td><td>LED</td></tr><tr><td>Design</td><td>Compact &amp; Lightweight</td></tr><tr><td>Usage</td><td>Home, Office, Bedroom</td></tr></tbody></table><h2>Why You'll Love It</h2><p>Enjoy a more comfortable environment while adding a beautiful decorative touch to your space. Its portable design makes it a practical choice for everyday use.</p><p><strong>What's in the Box?</strong></p><ul data-spread=\"false\"><li><p>1 × Mini Air Humidifier</p></li><li><p>1 × USB Cable</p></li></ul><p><strong>Order now from UniqDrop and bring comfort to your everyday life!</strong></p>",
    "features": [],
    "specifications": [],
    "variants": [],
    "variations": [],
    "colors": [
      "pink",
      "blue",
      "yellow"
    ],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": true,
    "isBestSeller": false,
    "isFeatured": false,
    "isFlashSale": true,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": true,
    "advanceDeliveryAmount": 120,
    "tags": [],
    "seoTitle": "Popular European and American style colorful – Buy Online in Bang",
    "seoDescription": "Convenient to use with compatible USB power sources.Designed for a peaceful environment.",
    "seoKeywords": [],
    "displayOrder": 5,
    "createdAt": "2026-11-08T05:43:04.829103+00:00",
    "updatedAt": "2026-11-09T10:53:28.966+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1786876083313",
    "name": "Mini Desktop Cartoon Humidifier With LED Light",
    "slug": "cute-animal-mini-air-humidifier-with-led-night-light",
    "category": "Smart Gadgets",
    "sku": "UD-HUM-001",
    "regularPrice": 1760,
    "salePrice": 1499,
    "discountPercentage": 15,
    "stockQuantity": 57,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788245268/uniqdrop/btscwcsijqaoirkoymeo.png",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788245269/uniqdrop/btpvlwu2zu45ayntzxfh.png"
    ],
    "shortDescription": "Cute Bear & Penguin Mini Air Humidifier – LED Light Aroma Diffuser",
    "fullDescription": "<h3>🐻 Mini Desktop Cartoon Humidifier With LED Light</h3><p>Bring a little more comfort and charm to your everyday space with this adorable Bear &amp; Penguin Mini Air Humidifier. Its gentle ultrasonic mist, soft ambient LED glow, and beautifully crafted character design make it a stylish addition to any modern interior.</p><p>Compact and elegant, it fits effortlessly beside your bed, on your desk, or anywhere you want a cosier, fresher, and more relaxing atmosphere.<br></p><p><br></p><h4>🌙 Perfect For</h4><ul><li>Bedroom &amp; Bedside Table</li><li>Office &amp; Workspace</li><li>Study Desk</li><li>Gaming Setup</li><li>Living Space &amp; Room Decor</li><li>Unique &amp; Thoughtful Gift Choice</li></ul><p><br></p><h4 style=\"margin: 10px 0px 4px; font-size: 16px; font-weight: 700; --tw-space-y-reverse: 0; line-height: 1.5; --tw-font-weight: 700; color: oklch(0.208 0.042 265.755); white-space: normal; margin-block: 6px;\">What's Included</h4><h3><ul data-start=\"1571\" data-end=\"1647\" style=\"padding: 0px 0px 0px 20px; --tw-space-y-reverse: 0; margin-block: 8px; color: oklch(0.279 0.041 260.031); font-size: 14px; font-weight: 500; white-space: normal;\"><li data-section-id=\"12nq0ee\" data-start=\"1571\" data-end=\"1610\" style=\"margin-block: 2px; --tw-leading: 1.625; line-height: 1.625;\">1 x Mini Desktop Cartoon Humidifier</li><li data-section-id=\"68bxn1\" data-start=\"1625\" data-end=\"1647\" style=\"margin-block: 2px; --tw-leading: 1.625; line-height: 1.625;\">1 x Type-C USB Cable</li><li data-section-id=\"12nq0ee\" data-start=\"1571\" data-end=\"1610\" style=\"--tw-leading: 1.625; line-height: 1.625; margin-block: 2px; --tw-space-y-reverse: 0;\">2 x Airflow Sticks</li><li data-section-id=\"12nq0ee\" data-start=\"1571\" data-end=\"1610\" style=\"--tw-leading: 1.625; line-height: 1.625; margin-block: 2px; --tw-space-y-reverse: 0;\">1 x Bear</li></ul><br><h4>❤️ Why You'll Love It</h4></h3><p>এটি শুধু একটি humidifier নয়—comfort, functionality এবং aesthetic design-এর দারুণ সমন্বয়। এর gentle cool mist আপনার রুমের শুষ্কতা দূর করে আর্দ্রতা বজায় রাখতে সাহায্য করে, আর soft ambient LED light তৈরি করে একটি চমৎকার শান্ত ও রিলাক্সিং পরিবেশ।</p><p>এর আকর্ষণীয় Bear &amp; Penguin character design এটিকে দৈনন্দিন ব্যবহারের পাশাপাশি ঘরের যেকোনো টেবিলে একটি দারুণ decorative piece হিসেবে ফুটিয়ে তোলে।<br></p><p><br></p><h4>🛍️ Delivery &amp; Trust</h4><p><span style=\"background-color: rgb(254, 240, 138);\"><strong>✨ Available now at UniqDrop Bangladesh.</strong></span> সারা বাংলাদেশে ফাস্ট ক্যাশ অন ডেলিভারি এবং ১০০% অথেনটিক কোয়ালিটি নিশ্চয়তা।</p>",
    "features": [
      "Fine Mist Humidification",
      "Soft Ambient LED Light",
      "Premium-Inspired Character Design",
      "Compact & Space-Efficient"
    ],
    "specifications": [
      {
        "key": "Product Name",
        "value": "Mini Air Humidifier"
      },
      {
        "key": "Origin",
        "value": "Imported"
      },
      {
        "key": "Material",
        "value": "Premium ABS & PP Plastic"
      },
      {
        "key": "Mist Type",
        "value": "Fine Mist"
      },
      {
        "key": "Usage",
        "value": "Indoor"
      }
    ],
    "variants": [],
    "variations": [],
    "colors": [
      "White"
    ],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": true,
    "isBestSeller": false,
    "isFeatured": true,
    "isFlashSale": true,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 120,
    "tags": [
      "Mini Air Humidifier",
      "Desktop Cartoon Humidifier",
      "Bear Humidifier",
      "Mini Humidifier with LED Light",
      "USB Mini Humidifier",
      "Bedroom Humidifier",
      "Desk Humidifier",
      "Portable Air Humidifier"
    ],
    "seoKeywords": [],
    "displayOrder": 5,
    "createdAt": "2026-08-16T10:28:04.038143+00:00",
    "updatedAt": "2026-11-09T10:13:30.331+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1788275967843",
    "name": "Fingertip Spinning Ball",
    "slug": "fingertip-spinning-ball",
    "category": "Toys & Kids",
    "sku": "UD-GIF-004",
    "regularPrice": 200,
    "salePrice": 150,
    "discountPercentage": 25,
    "stockQuantity": 42,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788275432/uniqdrop_products/zlixxpn4owzskvhvvgda.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788275436/uniqdrop_products/cole6cadjvimvw9pc1ry.webp"
    ],
    "videoUrl": "https://youtube.com/shorts/L77HBk4pHyY?si=NShwdRsNRmLwfgjP",
    "shortDescription": "",
    "fullDescription": "<h3>🌀 Fingertip Spinning Ball</h3>\n<p><span data-start=\"30\" data-end=\"299\">বাচ্চাদের হাতে মজার এক নতুন খেলনা! 🌀 এই Fingertip Spinning Ball হলো একটি colourful, interactive spinning toy, যেটি আঙুলের সাহায্যে সহজেই spin করা যায়। এর unique moving design ঘুরতে শুরু করলে দেখতে দারুণ লাগে এবং বাচ্চাদের playtime-এ যোগ করে extra fun ও excitement।&nbsp;</span><span data-start=\"301\" data-end=\"524\">এর bright colours, satisfying spinning motion এবং easy-to-use design বাচ্চাদের খুব সহজেই আকর্ষণ করবে। একা খেলা, বন্ধুদের সাথে spinning challenge কিংবা অবসর সময়ে fun activity—সবকিছুর জন্যই এটি হতে পারে দারুণ একটি choice।</span></p><p><span data-start=\"301\" data-end=\"524\"><br></span></p>\n\n<h4>❤️ Why You'll Love It?</h4>\n<p data-start=\"554\" data-end=\"813\"><span data-start=\"554\" data-end=\"813\">সাধারণ খেলনার থেকে আলাদা এই Fingertip Spinning Ball বাচ্চাদের জন্য তৈরি করে একটি fun ও interactive playing experience। শুধু হাতে ধরে রাখলেই নয়, spin করার মাধ্যমে প্রতিবার নতুনভাবে enjoy করা যায়। এর compact design হওয়ায় যেকোনো জায়গায় সহজেই সঙ্গে নেওয়া যায়।</span></p>\n<p data-start=\"815\" data-end=\"964\"><span data-start=\"815\" data-end=\"964\">নিজের বাচ্চার জন্য হোক কিংবা birthday, return gift বা special occasion-এর জন্য—ছোট্ট এই colourful toy হতে পারে একটি exciting ও memorable gift। 🎁</span></p><p data-start=\"815\" data-end=\"964\"><span data-start=\"815\" data-end=\"964\"><br></span></p><ul data-start=\"986\" data-end=\"1152\">\n</ul>\n<h4>👦 Suitable For</h4><ul><li>Kids &amp; Children</li><li>Indoor Play</li><li>Playtime Activities</li><li>Playing with Friends</li></ul><p><br></p><ul data-start=\"1350\" data-end=\"1383\">\n</ul>\n<h4>🛍️ Delivery &amp; Trust</h4>\n<p data-start=\"1411\" data-end=\"1529\" data-is-last-node=\"\" data-is-only-node=\"\"><span data-start=\"1411\" data-end=\"1529\" data-is-last-node=\"\"><b style=\"background-color: rgb(254, 240, 138);\">✨ Available now at UniqDrop Bangladesh.</b> সারা বাংলাদেশে ফাস্ট ক্যাশ অন ডেলিভারি এবং ১০০% অথেনটিক কোয়ালিটি নিশ্চয়তা।</span></p>",
    "features": [
      "Fun & Interactive Toy",
      "Smooth Spinning Motion",
      "Easy to Use",
      "Portable & Lightweight"
    ],
    "specifications": [
      {
        "key": "Product Type",
        "value": "Fingertip Spinning Ball"
      },
      {
        "key": "Material",
        "value": "ABS Plastic"
      },
      {
        "key": "Design",
        "value": "Interactive Spinning Ball"
      },
      {
        "key": "Usage",
        "value": "Playtime & Fidget Fun"
      }
    ],
    "variants": [],
    "variations": [],
    "colors": [
      "yellow",
      "purple",
      "green",
      "red"
    ],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": true,
    "isBestSeller": false,
    "isFeatured": false,
    "isFlashSale": true,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 120,
    "tags": [
      "Fingertip Spinning Ball",
      "Spinning Ball Toy",
      "Kids Spinning Toy",
      "Fidget Ball for Kids",
      "Interactive Kids Toy",
      "Fun Toy for Kids",
      "Sensory Fidget Toy",
      "Colorful Kids Toy",
      "Handheld Spinning Toy",
      "Kids Activity Toy",
      "Unique Kids Gift",
      "Birthday Gift for Kids",
      "UniqDrop Bangladesh"
    ],
    "seoKeywords": [],
    "displayOrder": 7,
    "createdAt": "2026-09-01T15:19:28.563947+00:00",
    "updatedAt": "2026-11-09T10:13:30.331+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1792586108121",
    "name": "New fashion men's ring classic elegant simple handsome cool wedding ring",
    "slug": "new-fashion-men-s-ring-classic-elegant-simple-handsome-cool-wedding-ring",
    "category": "Fashion Accessories",
    "sku": "UD-FASH-014",
    "regularPrice": 667,
    "salePrice": 567,
    "discountPercentage": 15,
    "stockQuantity": 4,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1792586108/uniqdrop_products/o5kuwreqezcwfnsij2ee.webp"
    ],
    "shortDescription": "",
    "fullDescription": "New fashion men's ring classic elegant simple handsome cool wedding ring",
    "features": [],
    "specifications": [],
    "variants": [],
    "variations": [],
    "colors": [],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": false,
    "isBestSeller": true,
    "isFeatured": true,
    "isFlashSale": false,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 120,
    "tags": [],
    "seoKeywords": [],
    "displayOrder": 9,
    "createdAt": "2026-10-21T12:35:10.017644+00:00",
    "updatedAt": "2026-11-09T10:13:30.331+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1792586032175",
    "name": "New i18promax smartphone with Dynamic Island",
    "slug": "new-i18promax-smartphone-with-dynamic-island",
    "category": "Mobile Accessories",
    "sku": "UD-GAD-011",
    "regularPrice": 666,
    "salePrice": 466,
    "discountPercentage": 30,
    "stockQuantity": 10,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1792586032/uniqdrop_products/vckksze9tejz5ciiyifa.webp"
    ],
    "shortDescription": "",
    "fullDescription": "New i18promax smartphone with Dynamic Island",
    "features": [],
    "specifications": [],
    "variants": [],
    "variations": [],
    "colors": [],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": false,
    "isBestSeller": false,
    "isFeatured": false,
    "isFlashSale": false,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 120,
    "tags": [],
    "seoKeywords": [],
    "displayOrder": 10,
    "createdAt": "2026-10-21T12:33:54.219704+00:00",
    "updatedAt": "2026-11-09T10:13:30.331+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1792585903449",
    "name": "Purle American High Street Style Ripped",
    "slug": "purle-american-high-street-style-ripped",
    "category": "Fashion Accessories",
    "sku": "UD-FASH-013",
    "regularPrice": 6777,
    "salePrice": 5760,
    "discountPercentage": 15,
    "stockQuantity": 10,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1792585901/uniqdrop_products/dgtlfyufjnxshdmwbsqs.webp"
    ],
    "shortDescription": "",
    "fullDescription": "Purle American High Street Style Ripped",
    "features": [],
    "specifications": [],
    "variants": [],
    "variations": [],
    "colors": [],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": false,
    "isBestSeller": false,
    "isFeatured": false,
    "isFlashSale": false,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 120,
    "tags": [],
    "seoKeywords": [],
    "displayOrder": 11,
    "createdAt": "2026-10-21T12:31:45.304436+00:00",
    "updatedAt": "2026-11-09T10:53:28.966+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1792585945397",
    "name": "Plain Cotton Six-Layer 12-Layer Thickeneded",
    "slug": "plain-cotton-six-layer-12-layer-thickeneded",
    "category": "Lifestyle",
    "sku": "UD-HOME-005",
    "regularPrice": 555,
    "salePrice": 472,
    "discountPercentage": 15,
    "stockQuantity": 56,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1792585945/uniqdrop_products/aaicnhl45gzmvbpo3dkj.webp"
    ],
    "shortDescription": "",
    "fullDescription": " Plain Cotton Six-Layer 12-Layer Thickeneded ",
    "features": [],
    "specifications": [],
    "variants": [],
    "variations": [],
    "colors": [],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": false,
    "isBestSeller": false,
    "isFeatured": false,
    "isFlashSale": false,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 120,
    "tags": [],
    "seoKeywords": [],
    "displayOrder": 12,
    "createdAt": "2026-10-21T12:32:27.572695+00:00",
    "updatedAt": "2026-11-09T10:13:30.331+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1792584971484",
    "name": "Carto card Pibala night light keychain",
    "slug": "carto-card-pibala-night-light-keychain",
    "category": "Toys & Kids",
    "sku": "UD-GIF-006",
    "regularPrice": 555,
    "salePrice": 472,
    "discountPercentage": 15,
    "stockQuantity": 55,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1792584970/uniqdrop_products/rn70acdsypmtdlvcw2if.webp"
    ],
    "shortDescription": "",
    "fullDescription": "Carto card Pibala night light keychain",
    "features": [],
    "specifications": [],
    "variants": [],
    "variations": [],
    "colors": [],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": false,
    "isBestSeller": false,
    "isFeatured": false,
    "isFlashSale": false,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 120,
    "tags": [],
    "seoKeywords": [],
    "displayOrder": 12,
    "createdAt": "2026-10-21T12:16:13.387541+00:00",
    "updatedAt": "2026-11-09T10:53:28.966+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1792584897150",
    "name": "Spot USB Charging Eye Protection Study Desk Lamp",
    "slug": "spot-usb-charging-eye-protection-study-desk-lamp",
    "category": "Electronics & Audio",
    "sku": "UD-GAD-010",
    "regularPrice": 1200,
    "salePrice": 840,
    "discountPercentage": 30,
    "stockQuantity": 77,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1792584864/uniqdrop_products/sq8cwcjriwazd1grqt60.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1792584867/uniqdrop_products/vlyxs9wekm0psyvmkenm.webp"
    ],
    "shortDescription": "",
    "fullDescription": "Spot USB Charging Eye Protection Study Desk Lamp",
    "features": [],
    "specifications": [],
    "variants": [],
    "variations": [],
    "colors": [],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": false,
    "isBestSeller": true,
    "isFeatured": false,
    "isFlashSale": false,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 120,
    "tags": [],
    "seoKeywords": [],
    "displayOrder": 13,
    "createdAt": "2026-10-21T12:14:59.59684+00:00",
    "updatedAt": "2026-11-09T10:53:28.966+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1788756186094",
    "name": "Cute Flower 2-in-1 Mini Bag Sealer & Cutter",
    "slug": "cute-flower-2-in-1-mini-bag-sealer-cutter",
    "category": "Fashion Accessories",
    "sku": "UD-GAD-008",
    "regularPrice": 399,
    "salePrice": 399,
    "discountPercentage": 0,
    "stockQuantity": 10,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788754981/uniqdrop_products/dxlbtgka7aubhpuposnb.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788754985/uniqdrop_products/fawzs78mbt8pvhtqjjlc.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788754989/uniqdrop_products/xvl8rqegi54j4kqyotnd.webp"
    ],
    "shortDescription": "",
    "fullDescription": "Cute Flower 2-in-1 Mini Bag Sealer & Cutter",
    "features": [
      "2-in-1 Multifunctional Design",
      "Heat Sealing Function",
      "Built-in Retractable Cutter",
      "Craft & DIY Friendly",
      "Compact & Portable",
      "Multi-Purpose Use"
    ],
    "specifications": [
      {
        "key": "Product Type",
        "value": "2-in-1 Mini Bag Sealer & Cutter"
      },
      {
        "key": "Functions",
        "value": "Heat Sealing + Sliding Cutter"
      },
      {
        "key": "Design",
        "value": "Cute Flower Design"
      },
      {
        "key": "Cutter",
        "value": "Built-in Retractable Blade"
      },
      {
        "key": "Best For",
        "value": "Food Bags, Packaging, Crafting & DIY"
      },
      {
        "key": "Available Colors",
        "value": "Pink, Light Green & Sky Blue"
      }
    ],
    "variants": [
      {
        "id": "var-1788755030152-vhat",
        "sku": "UD-GAD-008-V1",
        "name": "Orange blue",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788755035/uniqdrop_variants/txlpwvomvw9bjputtjqw.webp",
        "price": 399,
        "regularPrice": 450,
        "stockQuantity": 6
      },
      {
        "id": "var-1788755047607-49a0",
        "sku": "UD-GAD-008-V2",
        "name": "Rose pink",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788755052/uniqdrop_variants/z2wh0w1di41zp5sfphdb.webp",
        "price": 399,
        "regularPrice": 450,
        "stockQuantity": 6
      },
      {
        "id": "var-1788755063451-jjhf",
        "sku": "UD-GAD-008-V3",
        "name": "Sprout green",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788755068/uniqdrop_variants/iq2ye6cobrwauqjs2v86.webp",
        "price": 399,
        "regularPrice": 450,
        "stockQuantity": 6
      }
    ],
    "variations": [
      {
        "id": "var-1788755030152-vhat",
        "sku": "UD-GAD-008-V1",
        "name": "Orange blue",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788755035/uniqdrop_variants/txlpwvomvw9bjputtjqw.webp",
        "price": 399,
        "regularPrice": 450,
        "stockQuantity": 6
      },
      {
        "id": "var-1788755047607-49a0",
        "sku": "UD-GAD-008-V2",
        "name": "Rose pink",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788755052/uniqdrop_variants/z2wh0w1di41zp5sfphdb.webp",
        "price": 399,
        "regularPrice": 450,
        "stockQuantity": 6
      },
      {
        "id": "var-1788755063451-jjhf",
        "sku": "UD-GAD-008-V3",
        "name": "Sprout green",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788755068/uniqdrop_variants/iq2ye6cobrwauqjs2v86.webp",
        "price": 399,
        "regularPrice": 450,
        "stockQuantity": 6
      }
    ],
    "colors": [],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": false,
    "isBestSeller": false,
    "isFeatured": false,
    "isFlashSale": false,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 120,
    "tags": [
      "2 in 1 bag sealer and cutter",
      "mini bag sealer",
      "mini heat sealer",
      "portable bag sealer",
      "food bag sealer",
      "snack bag sealer",
      "mini cutter",
      "crafting cutter",
      "DIY cutting tool",
      "portable heat sealing machine",
      "flower bag sealer",
      "kitchen gadget",
      "packaging tool"
    ],
    "seoKeywords": [],
    "displayOrder": 15,
    "createdAt": "2026-09-07T04:43:07.335432+00:00",
    "updatedAt": "2026-11-09T18:26:21.017+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1791783403771",
    "name": "Pookie Gift Combo",
    "slug": "pookie-gift-combo",
    "category": "Smart Gadgets",
    "sku": "UD-GAD-009",
    "regularPrice": 999,
    "salePrice": 999,
    "discountPercentage": 0,
    "stockQuantity": 29,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1791783366/uniqdrop_products/mvkmrwz0sx8zszjco62u.webp"
    ],
    "shortDescription": "",
    "fullDescription": "Pookie Gift Combo",
    "features": [],
    "specifications": [],
    "variants": [],
    "variations": [],
    "colors": [],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": false,
    "isBestSeller": false,
    "isFeatured": false,
    "isFlashSale": false,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 120,
    "tags": [],
    "seoKeywords": [],
    "displayOrder": 17,
    "createdAt": "2026-10-12T05:36:46.39662+00:00",
    "updatedAt": "2026-11-09T10:13:30.331+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1788580218857",
    "name": "Digital LCD Timer & Stopwatch",
    "slug": "digital-lcd-timer-stopwatch",
    "category": "Smart Gadgets",
    "sku": "UD-GAD-007",
    "regularPrice": 499,
    "salePrice": 400,
    "discountPercentage": 20,
    "stockQuantity": 14,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788579806/uniqdrop_products/mfgoesmfzfbrx8wzid9i.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788579813/uniqdrop_products/heunk5wxsecpxvsreyrp.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788579813/uniqdrop_products/dfn1z9o1l77ftbv1db6q.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788579813/uniqdrop_products/ncsig0m665do36aqdnkt.webp"
    ],
    "shortDescription": "",
    "fullDescription": "<h3>🔥 Digital LCD Timer &amp; Stopwatch</h3><p data-start=\"467\" data-end=\"603\" class=\"PDq2pG_selectionAnchorContainer\">সময় মাপা, countdown করা কিংবা কোনো কাজের জন্য নির্দিষ্ট সময় সেট করা—সবকিছু সহজ করে তুলতে ব্যবহার করুন <span data-start=\"569\" data-end=\"602\" style=\"\">Digital LCD Timer &amp; Stopwatch</span>।<span aria-hidden=\"true\" class=\"PDq2pG_selectionAnchor\"></span></p><p data-start=\"605\" data-end=\"856\">এর <span data-start=\"608\" data-end=\"629\">large LCD display</span>-তে সময় পরিষ্কারভাবে দেখা যায় এবং <span data-start=\"663\" data-end=\"675\" style=\"\">Count Up</span> ও <span data-start=\"678\" data-end=\"692\" style=\"\">Count Down</span>—দুই ধরনের timing সুবিধা থাকায় এটি শুধু একটি সাধারণ stopwatch নয়, বরং cooking, study, workout, gaming, exam practice এবং daily time management-এর জন্যও বেশ কার্যকর।</p><p data-start=\"858\" data-end=\"1202\">সহজ <span data-start=\"862\" data-end=\"880\">Hour, Min, Sec</span> buttons দিয়ে প্রয়োজনীয় সময় সেট করা যায় এবং <span data-start=\"924\" data-end=\"938\">Start/Stop</span> button দিয়ে timing নিয়ন্ত্রণ করা যায়। নির্ধারিত সময় শেষ হলে alert দেওয়ার সুবিধাও রয়েছে, আর <span data-start=\"1030\" data-end=\"1045\">Clear/Flash</span> button দ্রুত reset ও visual alert ব্যবহারে সাহায্য করে। একই ধরনের মডেলগুলোতে loud alarm এবং flashing alert ব্যবহৃত হয়। <span class=\"contents\" data-content-reference-start=\"1161\" data-content-reference-end=\"1194\"><span class=\"\" data-state=\"closed\"></span></span></p><p>\n\n\n</p><p data-start=\"1204\" data-end=\"1331\">Compact এবং lightweight design-এর কারণে এটি kitchen counter, study desk, office table বা workout space-এ সহজেই ব্যবহার করা যায়।</p><p data-start=\"1204\" data-end=\"1331\"><br></p><h4><span role=\"text\"><strong data-start=\"1685\" data-end=\"1700\">❤️Perfect For</strong></span></h4><p data-start=\"1204\" data-end=\"1331\">\n</p><ul data-start=\"1702\" data-end=\"2184\">\n<li data-section-id=\"bsvg7a\" data-start=\"1702\" data-end=\"1760\">\n<span data-start=\"1704\" data-end=\"1724\" style=\"\">Cooking &amp; Baking</span> – রান্না বা baking-এর সময় নির্ধারণে\n</li>\n<li data-section-id=\"1t2rkm5\" data-start=\"1761\" data-end=\"1826\">\n<span data-start=\"1763\" data-end=\"1788\">Study &amp; Exam Practice</span> – পড়াশোনা ও পরীক্ষার সময় ম্যানেজ করতে\n</li>\n<li data-section-id=\"tiuhk6\" data-start=\"1827\" data-end=\"1890\">\n<span data-start=\"1829\" data-end=\"1851\">Workout &amp; Exercise</span> – exercise, workout ও training-এর জন্য\n</li>\n<li data-section-id=\"uo10wf\" data-start=\"1891\" data-end=\"1942\">\n<span data-start=\"1893\" data-end=\"1910\">Office &amp; Work</span> – task ও meeting timing-এর জন্য\n</li>\n<li data-section-id=\"65tf5x\" data-start=\"1943\" data-end=\"2003\">\n<span data-start=\"1945\" data-end=\"1968\">Gaming &amp; Activities</span> – games ও বিভিন্ন timed activities\n</li>\n<li data-section-id=\"1olgzkj\" data-start=\"2004\" data-end=\"2061\">\n<span data-start=\"2006\" data-end=\"2027\">Yoga &amp; Meditation</span> – নির্দিষ্ট সময় ধরে practice করতে</li>\n<li data-section-id=\"1kmrjf3\" data-start=\"2125\" data-end=\"2184\">\n<span data-start=\"2127\" data-end=\"2152\" style=\"\">Daily Time Management</span> – দৈনন্দিন কাজের সময় নিয়ন্ত্রণে</li></ul><p><br></p><h4><span role=\"text\"><strong data-start=\"2190\" data-end=\"2210\">✨ Available Colors</strong></span></h4><p data-start=\"2212\" data-end=\"2235\"><strong data-start=\"2212\" data-end=\"2235\">Blue | Pink | Green</strong></p><p>\n\n</p><p data-start=\"2237\" data-end=\"2299\">আপনার পছন্দ অনুযায়ী তিনটি stylish color থেকে বেছে নিতে পারবেন।</p><p data-start=\"2237\" data-end=\"2299\"><br></p><h4><span role=\"text\"><strong data-start=\"2305\" data-end=\"2330\">❤️Why You Should Buy It</strong></span></h4><p data-start=\"2332\" data-end=\"2376\"><span data-start=\"2332\" data-end=\"2376\">One small timer, multiple everyday uses.</span></p><p data-start=\"2237\" data-end=\"2299\">\n\n</p><p data-start=\"2378\" data-end=\"2722\">সময় মাপার জন্য আলাদা stopwatch, cooking-এর জন্য আলাদা timer বা study session-এর জন্য আলাদা solution রাখার প্রয়োজন নেই। <span data-start=\"2497\" data-end=\"2530\">Digital LCD Timer &amp; Stopwatch</span> একসাথে বিভিন্ন timing needs পূরণ করতে পারে। বড় display, সহজ controls এবং Count Up/Down functionality এটিকে ঘর, পড়াশোনা, অফিস ও fitness routine—সব জায়গার জন্য একটি practical gadget করে তুলেছে।</p>",
    "features": [
      "Count Up Stopwatch Function",
      "Countdown Timer Function",
      "Large & Clear LCD Display",
      "Hour, Minute & Second Setting",
      "Clear & Flash Alert Function",
      "Audible Alarm Reminder",
      "Easy-to-Use Button Controls",
      "Compact & Portable Design",
      "Multi-Purpose Everyday Timer"
    ],
    "specifications": [
      {
        "key": "Product Type",
        "value": "Digital LCD Timer & Stopwatch"
      },
      {
        "key": "Display",
        "value": "LCD Digital Display"
      },
      {
        "key": "Timing Modes",
        "value": "Count Up & Count Down"
      },
      {
        "key": "Controls",
        "value": "HOUR / MIN / SEC / START-STOP / CLEAR"
      },
      {
        "key": "Alert Function",
        "value": "Alarm & Flash Reminder"
      },
      {
        "key": "Design",
        "value": "Compact & Portable"
      },
      {
        "key": "Durability",
        "value": "Durable & Long-Lasting Build"
      },
      {
        "key": "Available Colors",
        "value": "Blue, Pink & Green"
      }
    ],
    "variants": [
      {
        "id": "var-1788579822278-uj2g",
        "sku": "UD-GAD-007-V1",
        "name": "Pink",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788579829/uniqdrop_variants/rwlpdicw91gvpuxrhh8c.webp",
        "price": 400,
        "regularPrice": 499,
        "stockQuantity": 4
      },
      {
        "id": "var-1788579838236-dvol",
        "sku": "UD-GAD-007-V2",
        "name": "Blue",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788579844/uniqdrop_variants/pjbnnadd1ffw46lgegi3.webp",
        "price": 400,
        "regularPrice": 499,
        "stockQuantity": 5
      },
      {
        "id": "var-1788579850724-efmb",
        "sku": "UD-GAD-007-V3",
        "name": "Green",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788579855/uniqdrop_variants/gay7q6isz5hdhxq0t9lb.webp",
        "price": 400,
        "regularPrice": 499,
        "stockQuantity": 5
      }
    ],
    "variations": [
      {
        "id": "var-1788579822278-uj2g",
        "sku": "UD-GAD-007-V1",
        "name": "Pink",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788579829/uniqdrop_variants/rwlpdicw91gvpuxrhh8c.webp",
        "price": 400,
        "regularPrice": 499,
        "stockQuantity": 4
      },
      {
        "id": "var-1788579838236-dvol",
        "sku": "UD-GAD-007-V2",
        "name": "Blue",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788579844/uniqdrop_variants/pjbnnadd1ffw46lgegi3.webp",
        "price": 400,
        "regularPrice": 499,
        "stockQuantity": 5
      },
      {
        "id": "var-1788579850724-efmb",
        "sku": "UD-GAD-007-V3",
        "name": "Green",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788579855/uniqdrop_variants/gay7q6isz5hdhxq0t9lb.webp",
        "price": 400,
        "regularPrice": 499,
        "stockQuantity": 5
      }
    ],
    "colors": [
      "pink",
      "blue",
      "green"
    ],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": true,
    "isBestSeller": false,
    "isFeatured": false,
    "isFlashSale": true,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 120,
    "tags": [
      "Digital Timer",
      "Digital Stopwatch",
      "LCD Timer",
      "Digital LCD Timer",
      "Countdown Timer",
      "Count Up Timer",
      "Digital Countdown Timer",
      "Stopwatch Timer",
      "Kitchen Timer",
      "Cooking Timer",
      "Study Timer",
      "Workout Timer",
      "Exam Timer",
      "Time Management Timer",
      "Digital Timer Bangladesh",
      "LCD Stopwatch Bangladesh",
      "Kitchen Timer Bangladesh",
      "Digital Stopwatch BD",
      "Study Timer BD",
      "Portable Digital Timer"
    ],
    "seoKeywords": [],
    "displayOrder": 17,
    "createdAt": "2026-09-05T03:50:20.420468+00:00",
    "updatedAt": "2026-11-09T10:53:28.966+00:00",
    "isDeleted": false
  },
  {
    "id": "prod-1788374958988",
    "name": "Cute Panda Night Light",
    "slug": "cute-panda-night-light",
    "category": "Home Decor",
    "sku": "UD-HOME-004",
    "regularPrice": 150,
    "salePrice": 140,
    "discountPercentage": 7,
    "stockQuantity": 12,
    "lowStockThreshold": 5,
    "rating": 5,
    "reviewCount": 0,
    "images": [
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788374154/uniqdrop_products/fwmcrrk6aijchnla2zrq.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788374158/uniqdrop_products/lhguybim66vim7r6vbit.webp",
      "https://res.cloudinary.com/ribaf5u7/image/upload/v1788374167/uniqdrop_products/y56wt3brt5hwgmlgeehx.webp"
    ],
    "shortDescription": "",
    "fullDescription": "<h3>🐼 Panda LED Night Light</h3><p data-start=\"409\" data-end=\"603\" class=\"PDq2pG_selectionAnchorContainer\">ঘরকে আরও সুন্দর, cozy এবং relaxing করে তুলতে নিয়ে আসুন <span data-start=\"464\" data-end=\"489\" style=\"\">Panda LED Night Light</span> — একটি adorable panda-shaped decorative lamp যা শুধু আলোই দেয় না, আপনার room décor-এ যোগ করে একটি charming touch।<span aria-hidden=\"true\" class=\"PDq2pG_selectionAnchor\"></span></p><p data-start=\"605\" data-end=\"873\">Cute panda design-এর কারণে এটি শিশুদের ঘর থেকে শুরু করে bedroom, study table, bedside table কিংবা office desk—প্রায় যেকোনো জায়গায় সুন্দরভাবে মানিয়ে যায়। রাতে এর <span data-start=\"766\" data-end=\"784\" style=\"\">soft warm glow</span> ঘরে তৈরি করে একটি শান্ত ও আরামদায়ক পরিবেশ, যা bedtime বা relaxing moments-এর জন্য দারুণ।</p><p data-start=\"875\" data-end=\"1084\">এর <span data-start=\"878\" data-end=\"894\">compact size</span> হওয়ায় খুব বেশি জায়গা লাগে না এবং ছোট্ট একটি decorative piece হিসেবেও এটি নজর কাড়ে। Sitting Panda ও Lying Panda—দুই ধরনের cute design থাকায় আপনার পছন্দ অনুযায়ী style বেছে নেওয়ার সুযোগ রয়েছে।</p><p>\n\n\n</p><p data-start=\"1086\" data-end=\"1309\">সবচেয়ে বড় কথা, এটি এমন একটি product যা <span data-start=\"1125\" data-end=\"1175\">cute décor + functional lighting + gift appeal</span>—তিনটি বিষয় একসাথে দেয়। Panda lovers, kids এবং cute room décor পছন্দ করেন এমন যেকোনো মানুষের জন্য এটি হতে পারে দারুণ একটি gift choice।</p><p data-start=\"1086\" data-end=\"1309\"><br></p><h4><span role=\"text\"><strong data-start=\"1605\" data-end=\"1620\"><font color=\"oklch(0.208 0.042 265.755)\"><span style=\"font-size: 16px;\">✨ </span></font>Perfect For</strong></span></h4><p data-start=\"1086\" data-end=\"1309\">\n</p><ul data-start=\"1622\" data-end=\"1812\">\n<li data-section-id=\"zybljo\" data-start=\"1622\" data-end=\"1647\">\nBedroom &amp; Bedside Table\n</li>\n<li data-section-id=\"1k4wcgg\" data-start=\"1648\" data-end=\"1669\">\nKids Room &amp; Nursery\n</li>\n<li data-section-id=\"gpylvd\" data-start=\"1670\" data-end=\"1683\">\nStudy Table\n</li>\n<li data-section-id=\"t36ooh\" data-start=\"1684\" data-end=\"1697\">\nOffice Desk\n</li>\n<li data-section-id=\"1k2u5pz\" data-start=\"1698\" data-end=\"1717\">\nLiving Room Décor</li>\n<li data-section-id=\"1aowmdo\" data-start=\"1762\" data-end=\"1797\">\nBirthday &amp; Special Occasion Gifts</li></ul><p><br></p><h4><span style=\"color: oklch(0.208 0.042 265.755); font-size: 16px;\">❤️</span>Why You'll Love It</h4><p>\nএই Panda Night Light-এর adorable appearance সহজেই নজর কাড়ে, আর warm glow ঘরে এনে দেয় একটি সুন্দর, peaceful ambience। নিজের room সাজানো হোক বা প্রিয় কাউকে cute gift দেওয়া—দুই ক্ষেত্রেই এটি একটি attractive choice।</p><p><br></p><h4 style=\"font-size: 16px; color: oklch(0.208 0.042 265.755); line-height: 1.5; margin-block: 6px; --tw-font-weight: 700;\">🛍️ Delivery &amp; Trust</h4><p style=\"margin-block: 6px;\"><span style=\"background-color: rgb(254, 240, 138);\"><span style=\"font-weight: 700; --tw-font-weight: 700; color: oklch(0.208 0.042 265.755);\">✨ Available now at UniqDrop Bangladesh.</span></span> সারা বাংলাদেশে ফাস্ট ক্যাশ অন ডেলিভারি এবং ১০০% অথেনটিক কোয়ালিটি নিশ্চয়তা।</p>",
    "features": [
      "Adorable Panda-Shaped Design",
      "Soft & Warm LED Glow",
      "Cute Decorative Night Lamp",
      "Compact & Space-Saving",
      "Perfect for Bedside & Desk",
      "Cozy & Relaxing Room Ambience"
    ],
    "specifications": [
      {
        "key": "Product Type",
        "value": "Panda LED Night Light"
      },
      {
        "key": "Light Type",
        "value": "LED"
      },
      {
        "key": "Light Color",
        "value": "Warm / Soft Glow"
      },
      {
        "key": "Style Options",
        "value": "Sitting Panda / Lying Panda"
      },
      {
        "key": "Usage",
        "value": "Night Light & Room Décor"
      },
      {
        "key": "Best Placement",
        "value": "Bedroom, Bedside, Desk & Study Table"
      }
    ],
    "variants": [
      {
        "id": "var-1788374180704-k2wk",
        "sku": "UD-HOME-004-V1",
        "name": "Panda sitting",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788374185/uniqdrop_variants/kzefbtsiwyvmorurd9vl.webp",
        "price": 140,
        "regularPrice": 150,
        "stockQuantity": 55
      },
      {
        "id": "var-1788374207428-yqmw",
        "sku": "UD-HOME-004-V2",
        "name": "Panda lying",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788374211/uniqdrop_variants/ivz2kmlu7e2hrcgodcct.webp",
        "price": 140,
        "regularPrice": 150,
        "stockQuantity": 40
      }
    ],
    "variations": [
      {
        "id": "var-1788374180704-k2wk",
        "sku": "UD-HOME-004-V1",
        "name": "Panda sitting",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788374185/uniqdrop_variants/kzefbtsiwyvmorurd9vl.webp",
        "price": 140,
        "regularPrice": 150,
        "stockQuantity": 55
      },
      {
        "id": "var-1788374207428-yqmw",
        "sku": "UD-HOME-004-V2",
        "name": "Panda lying",
        "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788374211/uniqdrop_variants/ivz2kmlu7e2hrcgodcct.webp",
        "price": 140,
        "regularPrice": 150,
        "stockQuantity": 40
      }
    ],
    "colors": [],
    "sizes": [],
    "attributes": [],
    "weightKg": 0,
    "dimensions": {
      "width": 0,
      "height": 0,
      "length": 0
    },
    "trackStock": true,
    "allowBackorder": false,
    "relatedProductIds": [],
    "upsellProductIds": [],
    "productStatus": "active",
    "isNew": false,
    "isTrending": true,
    "isBestSeller": false,
    "isFeatured": false,
    "isFlashSale": true,
    "isFreeDelivery": false,
    "isFreeShipping": false,
    "requireAdvanceDelivery": false,
    "advanceDeliveryAmount": 120,
    "tags": [
      "Panda Night Light",
      "Panda LED Lamp",
      "Panda Night Lamp",
      "Cute Panda Lamp",
      "Panda LED Night Light",
      "Panda Room Decor",
      "Cute Night Light",
      "Animal Night Light",
      "Kids Night Lamp",
      "Bedside Night Light",
      "Decorative LED Lamp",
      "Cute Room Decor",
      "Panda Gift",
      "Kids Room Light",
      "Panda Lamp Bangladesh",
      "Cute Night Lamp Bangladesh",
      "Panda Light BD"
    ],
    "seoKeywords": [],
    "displayOrder": 18,
    "createdAt": "2026-09-02T18:49:20.736163+00:00",
    "updatedAt": "2026-11-09T10:53:28.966+00:00",
    "isDeleted": false
  }
];

export const initialBanners: Banner[] = [];

export const initialOrders: Order[] = [];

export const initialReviews: Review[] = [
  {
    "id": "rev-1793900488842-7cby",
    "productId": "prod-1788343968147",
    "userName": "Nirob",
    "rating": 5,
    "comment": "Outstanding product",
    "photos": [],
    "date": "2026-11-05",
    "verifiedPurchase": true,
    "status": "Approved",
    "isDeleted": false
  }
];

export const initialCustomers: Customer[] = [];

export const initialCustomerReviewImages: CustomerReviewImage[] = [
  {
    "id": "rev-img-1",
    "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788337513/uniqdrop_reviews/q6zmawg0my2t1oqietdo.webp",
    "title": "Customer Review 1",
    "displayOrder": 1,
    "isActive": true,
    "isDeleted": false,
    "createdAt": "2026-08-30T04:54:51.001798+00:00"
  },
  {
    "id": "rev-img-2",
    "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1792731076/uniqdrop_reviews/vooo2up0clvnmuwbg3oh.png",
    "title": "Customer Review 2",
    "displayOrder": 2,
    "isActive": true,
    "isDeleted": false,
    "createdAt": "2026-08-30T04:54:51.001798+00:00"
  },
  {
    "id": "rev-img-3",
    "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1793172599/uniqdrop_reviews/hoiwsutzl6oidlc7ltlx.png",
    "title": "Customer Review 3",
    "displayOrder": 3,
    "isActive": true,
    "isDeleted": false,
    "createdAt": "2026-08-30T04:54:51.001798+00:00"
  },
  {
    "id": "rev-img-4",
    "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788581087/uniqdrop_reviews/qaelenuc5xt8koepnpu7.webp",
    "title": "Customer Review 4",
    "displayOrder": 4,
    "isActive": true,
    "isDeleted": false,
    "createdAt": "2026-08-30T04:54:51.001798+00:00"
  },
  {
    "id": "rev-img-5",
    "image": "https://res.cloudinary.com/ribaf5u7/image/upload/v1788581100/uniqdrop_reviews/v8obekmddv3yygglpzyd.webp",
    "title": "Customer Review",
    "displayOrder": 5,
    "isActive": true,
    "isDeleted": false,
    "createdAt": "2026-08-30T05:04:17.571338+00:00"
  }
];

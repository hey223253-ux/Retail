export type CurrencyCode = "USD";

export type LoyaltyTier = "Bronze" | "Silver" | "Gold" | "Platinum";

export type PreferredChannel = "email" | "sms" | "push" | "whatsapp";

export type FulfillmentMethod = "ship_to_home" | "click_and_collect";

export type LocationType = "dc" | "store";

export type CatalogPrice = {
  currency: CurrencyCode;
  list: number;
  sale?: number;
};

export type Product = {
  sku: string;
  barcode: string;
  name: string;
  brand: string;
  category: string;
  subcategory: string;
  attributes: Record<string, unknown>;
  price: CatalogPrice;
  heroImageUrl: string;
  galleryImageUrls: string[];
  rating: { average: number; count: number };
  tags: string[];
};

export type Location = {
  id: string;
  type: LocationType;
  name: string;
  timezone: string;
  address: {
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  geo: { lat: number; lng: number };
};

export type InventoryLocationRecord = {
  locationId: string;
  onHand: number;
  reserved: number;
  restockDate: string | null;
};

export type InventorySkuRecord = {
  sku: string;
  locations: InventoryLocationRecord[];
};

export type Customer = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  demographics: {
    ageRange: string;
    gender: string;
    locale: string;
    city: string;
    state: string;
    country: string;
  };
  loyalty: {
    tier: LoyaltyTier;
    pointsBalance: number;
    memberSince: string;
  };
  preferences: {
    preferredChannels: PreferredChannel[];
    preferredCategories: string[];
    preferredStoreId: string;
  };
  purchaseHistory: Array<{
    orderId: string;
    placedAt: string;
    channel: string;
    fulfillment: { method: FulfillmentMethod; locationId?: string };
    items: Array<{ sku: string; qty: number; unitPrice: number }>;
    totals: {
      subtotal: number;
      discount: number;
      tax: number;
      shipping: number;
      grandTotal: number;
    };
    payments: Array<Record<string, unknown>>;
  }>;
};

export type CouponDefinition = {
  code: string;
  type: "percent" | "amount" | "shipping";
  value: number;
  minSpend: number;
  stackable: boolean;
  eligibleCategories: string[];
  expiresAt: string;
};

export type PromotionRules = {
  currency: CurrencyCode;
  tiers: Array<{ tier: LoyaltyTier; tierDiscountPercent: number; pointsEarnRate: number }>;
  points: { valuePerPoint: number; maxRedemptionPercentOfSubtotal: number };
  coupons: CouponDefinition[];
};

export type FulfillmentSlot = {
  slotId: string;
  method: FulfillmentMethod;
  locationId: string;
  start: string;
  end: string;
  capacity: number;
};

export type SimulationOptions = {
  latencyMs?: number;
  errorRate?: number;
  forceErrorCode?: string;
};

export type PaymentMethodInput =
  | {
      type: "card";
      cardNumber: string;
      expMonth?: number;
      expYear?: number;
      cvc?: string;
    }
  | {
      type: "upi";
      vpa: string;
    }
  | {
      type: "gift_card";
      giftCardNumber: string;
      pin?: string;
    }
  | {
      type: "cash";
      tendered?: number;
    };

export type PaymentAuthorization = {
  authorizationId: string;
  status: "authorized" | "declined" | "pending";
  amount: number;
  currency: CurrencyCode;
  method: PaymentMethodInput;
  createdAt: string;
  failure?: {
    code: string;
    message: string;
    retryable: boolean;
  };
};

export type PaymentCapture = {
  captureId: string;
  authorizationId: string;
  status: "captured";
  amount: number;
  currency: CurrencyCode;
  createdAt: string;
};

export type PaymentRefund = {
  refundId: string;
  captureId: string;
  status: "refunded";
  amount: number;
  currency: CurrencyCode;
  createdAt: string;
};

export type MoneyBreakdown = {
  currency: CurrencyCode;
  subtotal: number;
  tierDiscount: { percent: number; amount: number };
  couponDiscounts: Array<{ code: string; amount: number; type: "percent" | "amount" | "shipping" }>;
  pointsRedemption: { points: number; amount: number };
  shipping: { base: number; discounted: number };
  tax: number;
  total: number;
};

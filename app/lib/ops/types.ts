export type FulfillmentChannel =
  | "SHIP_TO_HOME"
  | "CLICK_AND_COLLECT"
  | "IN_STORE_PICKUP";

export type LocationType = "WAREHOUSE" | "STORE";

export type OrderItem = {
  sku: string;
  quantity: number;
};

export type LocationCapabilities = {
  shipToHome: boolean;
  clickAndCollect: boolean;
  inStorePickup: boolean;
};

export type Location = {
  id: string;
  type: LocationType;
  name: string;
  zip: string;
  lat: number;
  lng: number;
  capabilities: LocationCapabilities;
  inventory: Record<string, number>;
};

export type InventoryAgentRequest = {
  items: OrderItem[];
  customerZip: string;
  preferredStoreId?: string;
  allowSplit?: boolean;
};

export type InventoryLineAvailability = {
  sku: string;
  requested: number;
  available: number;
};

export type InventoryLocationSummary = {
  locationId: string;
  locationType: LocationType;
  distanceKm: number;
  canFulfillAllItems: boolean;
  lineAvailability: InventoryLineAvailability[];
};

export type InventoryChannelAvailability = {
  channel: FulfillmentChannel;
  available: boolean;
  candidateLocations: InventoryLocationSummary[];
};

export type InventoryAllocation = {
  locationId: string;
  locationType: LocationType;
  distanceKm: number;
  items: OrderItem[];
  reservationId: string;
};

export type InventoryAgentResponse = {
  availabilityByChannel: Record<FulfillmentChannel, InventoryChannelAvailability>;
  recommendation: {
    channel: FulfillmentChannel | "SPLIT";
    rationale: string[];
  };
  allocations: InventoryAllocation[];
  outOfStock: InventoryLineAvailability[];
};

export type PaymentMethod =
  | {
      type: "GIFT_CARD";
      giftCardNumber: string;
      pin: string;
    }
  | {
      type: "SAVED_CARD";
      savedCardId: string;
    }
  | {
      type: "UPI";
      upiId: string;
    }
  | {
      type: "POS";
      storeId: string;
    };

export type PaymentAgentRequest = {
  orderId: string;
  amount: number;
  currency: string;
  methods: PaymentMethod[];
  maxRetriesPerMethod?: number;
};

export type PaymentAttempt = {
  method: PaymentMethod;
  amount: number;
  status: "SUCCESS" | "DECLINED" | "PENDING";
  referenceId: string;
  failureCode?: string;
};

export type PaymentAgentResponse = {
  orderId: string;
  status: "SUCCESS" | "FAILED" | "PENDING";
  paidAmount: number;
  remainingAmount: number;
  attempts: PaymentAttempt[];
  failure?: {
    code: string;
    safeMessage: string;
    retryAdvice: string;
  };
  salesInstructions: {
    customerMessage: string;
    suggestedNextActions: string[];
  };
};

export type FulfillmentAgentRequest = {
  orderId: string;
  customerZip: string;
  channel: FulfillmentChannel | "SPLIT";
  allocations: InventoryAllocation[];
  requestedDeliveryDateISO?: string;
  requestedPickupDateISO?: string;
};

export type FulfillmentRecord = {
  fulfillmentId: string;
  type: "DELIVERY" | "PICKUP";
  locationId: string;
  slot: {
    startISO: string;
    endISO: string;
  };
  status: "CONFIRMED" | "PENDING" | "FAILED";
  trackingReference: string;
};

export type FulfillmentAgentResponse = {
  orderId: string;
  status: "CONFIRMED" | "PENDING" | "FAILED";
  records: FulfillmentRecord[];
  salesInstructions: {
    customerMessage: string;
    internalNotes: string[];
  };
};

export type OpsPipelineRequest = {
  orderId: string;
  items: OrderItem[];
  customerZip: string;
  payment: Omit<PaymentAgentRequest, "orderId">;
  requestedDeliveryDateISO?: string;
  requestedPickupDateISO?: string;
};

export type OpsPipelineResponse = {
  inventory: InventoryAgentResponse;
  payment: PaymentAgentResponse;
  fulfillment?: FulfillmentAgentResponse;
};

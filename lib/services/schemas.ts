import { z } from "zod";

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    retryable: z.boolean().optional(),
    details: z.unknown().optional()
  })
});

export const ApiMetaSchema = z
  .object({
    generatedAt: z.string()
  })
  .passthrough();

export const apiOkSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({
    data: dataSchema,
    meta: ApiMetaSchema
  });

export const ProductSchema = z.object({
  sku: z.string(),
  barcode: z.string(),
  name: z.string(),
  brand: z.string(),
  category: z.string(),
  subcategory: z.string(),
  attributes: z.record(z.unknown()),
  price: z.object({
    currency: z.literal("USD"),
    list: z.number(),
    sale: z.number().optional()
  }),
  heroImageUrl: z.string(),
  galleryImageUrls: z.array(z.string()),
  rating: z.object({ average: z.number(), count: z.number() }),
  tags: z.array(z.string())
});

export const LocationSchema = z.object({
  id: z.string(),
  type: z.enum(["dc", "store"]),
  name: z.string(),
  timezone: z.string(),
  address: z.object({
    line1: z.string(),
    city: z.string(),
    state: z.string(),
    postalCode: z.string(),
    country: z.string()
  }),
  geo: z.object({ lat: z.number(), lng: z.number() })
});

export const InventoryLocationSchema = z.object({
  locationId: z.string(),
  onHand: z.number(),
  reserved: z.number(),
  restockDate: z.string().nullable(),
  available: z.number().optional(),
  location: LocationSchema.optional()
});

export const InventoryResponseSchema = z.object({
  data: z.object({
    sku: z.string(),
    byLocation: z.array(InventoryLocationSchema)
  }),
  meta: ApiMetaSchema
});

export const CustomerSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  phone: z.string(),
  demographics: z.object({
    ageRange: z.string(),
    gender: z.string(),
    locale: z.string(),
    city: z.string(),
    state: z.string(),
    country: z.string()
  }),
  loyalty: z.object({
    tier: z.enum(["Bronze", "Silver", "Gold", "Platinum"]),
    pointsBalance: z.number(),
    memberSince: z.string()
  }),
  preferences: z.object({
    preferredChannels: z.array(z.enum(["email", "sms", "push", "whatsapp"])),
    preferredCategories: z.array(z.string()),
    preferredStoreId: z.string()
  }),
  purchaseHistory: z.array(
    z.object({
      orderId: z.string(),
      placedAt: z.string(),
      channel: z.string(),
      fulfillment: z.object({
        method: z.enum(["ship_to_home", "click_and_collect"]),
        locationId: z.string().optional()
      }),
      items: z.array(z.object({ sku: z.string(), qty: z.number(), unitPrice: z.number() })),
      totals: z.object({
        subtotal: z.number(),
        discount: z.number(),
        tax: z.number(),
        shipping: z.number(),
        grandTotal: z.number()
      }),
      payments: z.array(z.record(z.unknown()))
    })
  )
});

export const MoneyBreakdownSchema = z.object({
  currency: z.literal("USD"),
  subtotal: z.number(),
  tierDiscount: z.object({ percent: z.number(), amount: z.number() }),
  couponDiscounts: z.array(
    z.object({
      code: z.string(),
      amount: z.number(),
      type: z.enum(["percent", "amount", "shipping"])
    })
  ),
  pointsRedemption: z.object({ points: z.number(), amount: z.number() }),
  shipping: z.object({ base: z.number(), discounted: z.number() }),
  tax: z.number(),
  total: z.number()
});

export const LoyaltyApplyResponseSchema = z.object({
  data: z.object({
    customerId: z.string(),
    appliedTier: z.string(),
    breakdown: MoneyBreakdownSchema,
    appliedCoupons: z.array(z.object({ code: z.string(), type: z.string(), amount: z.number() })),
    rejectedCoupons: z.array(z.object({ code: z.string(), reason: z.string() }))
  }),
  meta: ApiMetaSchema
});

export const PaymentAuthorizationSchema = z.object({
  authorizationId: z.string(),
  status: z.enum(["authorized", "declined", "pending"]),
  amount: z.number(),
  currency: z.literal("USD"),
  method: z.object({ type: z.string() }).passthrough(),
  createdAt: z.string(),
  failure: z
    .object({
      code: z.string(),
      message: z.string(),
      retryable: z.boolean()
    })
    .optional()
});

export const PaymentCaptureSchema = z.object({
  captureId: z.string(),
  authorizationId: z.string(),
  status: z.literal("captured"),
  amount: z.number(),
  currency: z.literal("USD"),
  createdAt: z.string()
});

export const PaymentRefundSchema = z.object({
  refundId: z.string(),
  captureId: z.string(),
  status: z.literal("refunded"),
  amount: z.number(),
  currency: z.literal("USD"),
  createdAt: z.string()
});

export const FulfillmentSlotSchema = z.object({
  slotId: z.string(),
  method: z.enum(["ship_to_home", "click_and_collect"]),
  locationId: z.string(),
  start: z.string(),
  end: z.string(),
  capacity: z.number(),
  remaining: z.number().optional()
});

export const PosScanResponseSchema = z.object({
  data: z.object({
    barcode: z.string(),
    product: ProductSchema,
    scannedAt: z.string()
  }),
  meta: ApiMetaSchema
});

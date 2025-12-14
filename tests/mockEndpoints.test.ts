import { describe, expect, it } from "vitest";
import type { NextRequest } from "next/server";
import { z } from "zod";

import {
  apiOkSchema,
  ApiErrorSchema,
  CustomerSchema,
  LoyaltyApplyResponseSchema,
  PaymentAuthorizationSchema,
  PaymentCaptureSchema,
  PaymentRefundSchema,
  PosScanResponseSchema,
  ProductSchema
} from "@/lib/services/schemas";

import { GET as catalogGET } from "@/app/api/mock/catalog/route";
import { GET as customersGET } from "@/app/api/mock/customers/route";
import { GET as recommendationsGET } from "@/app/api/mock/recommendations/route";
import { GET as inventoryGET } from "@/app/api/mock/inventory/route";
import { POST as inventoryReservePOST } from "@/app/api/mock/inventory/reserve/route";
import { POST as loyaltyApplyPOST } from "@/app/api/mock/loyalty/apply/route";
import { POST as paymentsAuthorizePOST } from "@/app/api/mock/payments/authorize/route";
import { POST as paymentsCapturePOST } from "@/app/api/mock/payments/capture/route";
import { POST as paymentsRefundPOST } from "@/app/api/mock/payments/refund/route";
import { GET as fulfillmentSlotsGET } from "@/app/api/mock/fulfillment/slots/route";
import { POST as fulfillmentReservePOST } from "@/app/api/mock/fulfillment/reserve/route";
import { POST as posScanPOST } from "@/app/api/mock/pos/scan/route";
import { POST as posCheckoutPOST } from "@/app/api/mock/pos/checkout/route";

import customersFixture from "@/data/mock/customers.json";
import catalogFixture from "@/data/mock/catalog.json";
import inventoryFixture from "@/data/mock/inventory.json";
import locationsFixture from "@/data/mock/locations.json";

const asNextRequest = (req: Request) => req as unknown as NextRequest;

const json = async (res: Response): Promise<unknown> => res.json();

describe("mock endpoints", () => {
  it("mock fixture data matches schemas (drift guard)", () => {
    z.array(CustomerSchema).min(10).parse(customersFixture);
    const parsedCatalog = z.array(ProductSchema).min(10).parse(catalogFixture);

    const parsedLocations = z.array(z.object({ id: z.string() })).parse(locationsFixture);
    const locationIds = new Set(parsedLocations.map((l) => l.id));
    const skuIds = new Set(parsedCatalog.map((p) => p.sku));

    const invSchema = z.array(
      z.object({
        sku: z.string(),
        locations: z.array(
          z.object({
            locationId: z.string(),
            onHand: z.number(),
            reserved: z.number(),
            restockDate: z.string().nullable()
          })
        )
      })
    );

    const invParsed = invSchema.parse(inventoryFixture);
    expect(invParsed.length).toBeGreaterThanOrEqual(10);

    for (const r of invParsed) {
      expect(skuIds.has(r.sku)).toBe(true);
      for (const l of r.locations) expect(locationIds.has(l.locationId)).toBe(true);
    }
  });
  it("GET /mock/catalog returns realistic product list", async () => {
    const req = new Request("http://localhost/api/mock/catalog");
    const res = await catalogGET(asNextRequest(req));
    expect(res.status).toBe(200);

    const body = await json(res);

    const schema = apiOkSchema(z.object({ products: z.array(ProductSchema).min(10) }));
    expect(schema.safeParse(body).success).toBe(true);
  });

  it("GET /mock/customers returns >=10 customers", async () => {
    const req = new Request("http://localhost/api/mock/customers");
    const res = await customersGET(asNextRequest(req));
    expect(res.status).toBe(200);

    const body = await json(res);
    const schema = apiOkSchema(z.object({ customers: z.array(CustomerSchema).min(10) }));
    expect(schema.safeParse(body).success).toBe(true);
  });

  it("GET /mock/recommendations supports customer-aware recs", async () => {
    const req = new Request("http://localhost/api/mock/recommendations?customerId=CUST_1001&limit=5");
    const res = await recommendationsGET(asNextRequest(req));
    expect(res.status).toBe(200);

    const body = await json(res);
    const schema = apiOkSchema(
      z.object({
        recommendations: z.array(ProductSchema).min(1),
        rationale: z.array(z.string())
      })
    );
    expect(schema.safeParse(body).success).toBe(true);
  });

  it("GET /mock/inventory answers location-aware stock queries", async () => {
    const req = new Request("http://localhost/api/mock/inventory?sku=TSHIRT-ACME-001");
    const res = await inventoryGET(asNextRequest(req));
    expect(res.status).toBe(200);

    const body = await json(res);
    const schema = apiOkSchema(
      z.object({
        sku: z.string(),
        byLocation: z.array(
          z.object({
            locationId: z.string(),
            onHand: z.number(),
            reserved: z.number(),
            available: z.number()
          }).passthrough()
        )
      })
    );
    const parsed = schema.parse(body);
    expect(parsed.data.byLocation.length).toBeGreaterThanOrEqual(4);
  });

  it("POST /mock/inventory/reserve reserves inventory and returns reservation", async () => {
    const req = new Request("http://localhost/api/mock/inventory/reserve", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sku: "TSHIRT-ACME-001", locationId: "STORE_NYC_001", qty: 1 })
    });

    const res = await inventoryReservePOST(req as any);
    expect(res.status).toBe(200);
    const body = await json(res);
    const schema = apiOkSchema(
      z.object({
        reservation: z.object({ reservationId: z.string(), sku: z.string(), locationId: z.string(), qty: z.number() })
      })
    );
    expect(schema.safeParse(body).success).toBe(true);
  });

  it("POST /mock/inventory/reserve returns OUT_OF_STOCK for excessive qty", async () => {
    const req = new Request("http://localhost/api/mock/inventory/reserve", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sku: "BOOT-EMBER-401", locationId: "STORE_ATX_003", qty: 99 })
    });

    const res = await inventoryReservePOST(req as any);
    expect(res.status).toBe(409);
    const body = await json(res);
    expect(ApiErrorSchema.safeParse(body).success).toBe(true);
    expect(body.error.code).toBe("OUT_OF_STOCK");
  });

  it("POST /mock/loyalty/apply calculates tier + coupon + points breakdown", async () => {
    const req = new Request("http://localhost/api/mock/loyalty/apply", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customerId: "CUST_1001",
        items: [
          { sku: "TSHIRT-ACME-001", qty: 2 },
          { sku: "HOME-MUG-802", qty: 1 }
        ],
        couponCodes: ["WELCOME10", "TAKE5"],
        redeemPoints: 1000,
        fulfillmentMethod: "ship_to_home"
      })
    });

    const res = await loyaltyApplyPOST(req as any);
    expect(res.status).toBe(200);
    const body = await json(res);
    const parsed = LoyaltyApplyResponseSchema.parse(body);
    expect(parsed.data.breakdown.total).toBeLessThan(parsed.data.breakdown.subtotal + parsed.data.breakdown.shipping.base);
  });

  it("POST /mock/payments supports authorize/capture/refund", async () => {
    const authReq = new Request("http://localhost/api/mock/payments/authorize", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ amount: 42.5, method: { type: "card", cardNumber: "4111111111111111" } })
    });

    const authRes = await paymentsAuthorizePOST(authReq as any);
    expect(authRes.status).toBe(200);
    const authBody = await json(authRes);
    const authorization = apiOkSchema(z.object({ authorization: PaymentAuthorizationSchema })).parse(authBody).data.authorization;
    expect(authorization.status).toBe("authorized");

    const capReq = new Request("http://localhost/api/mock/payments/capture", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ authorizationId: authorization.authorizationId })
    });

    const capRes = await paymentsCapturePOST(capReq as any);
    expect(capRes.status).toBe(200);
    const capBody = await json(capRes);
    const capture = apiOkSchema(z.object({ capture: PaymentCaptureSchema })).parse(capBody).data.capture;

    const refundReq = new Request("http://localhost/api/mock/payments/refund", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ captureId: capture.captureId, amount: 10 })
    });

    const refundRes = await paymentsRefundPOST(refundReq as any);
    expect(refundRes.status).toBe(200);
    const refundBody = await json(refundRes);
    const refund = apiOkSchema(z.object({ refund: PaymentRefundSchema })).parse(refundBody).data.refund;
    expect(refund.amount).toBe(10);
  });

  it("POST /mock/payments/authorize returns decline errors with codes", async () => {
    const req = new Request("http://localhost/api/mock/payments/authorize", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ amount: 10, method: { type: "card", cardNumber: "5555555555550002" } })
    });

    const res = await paymentsAuthorizePOST(req as any);
    expect(res.status).toBe(402);
    const body = await json(res);
    expect(ApiErrorSchema.safeParse(body).success).toBe(true);
    expect(body.error.code).toBe("PAYMENT_DECLINED");
    expect(body.error.details.failureCode).toBe("insufficient_funds");
  });

  it("GET /mock/fulfillment/slots + POST /mock/fulfillment/reserve reserves capacity", async () => {
    const slotsReq = new Request("http://localhost/api/mock/fulfillment/slots?method=click_and_collect&locationId=STORE_NYC_001");
    const slotsRes = await fulfillmentSlotsGET(slotsReq as any);
    expect(slotsRes.status).toBe(200);

    const slotsBody = await json(slotsRes);
    const slotsParsed = apiOkSchema(
      z.object({
        slots: z.array(z.object({ slotId: z.string(), remaining: z.number() }).passthrough()).min(1)
      })
    ).parse(slotsBody);

    const slotId = slotsParsed.data.slots[0].slotId;

    const reserveReq = new Request("http://localhost/api/mock/fulfillment/reserve", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slotId, orderId: "ORDER_123" })
    });

    const reserveRes = await fulfillmentReservePOST(reserveReq as any);
    expect(reserveRes.status).toBe(200);
    const reserveBody = await json(reserveRes);
    const reserveSchema = apiOkSchema(z.object({ reservation: z.any() }));
    expect(reserveSchema.safeParse(reserveBody).success).toBe(true);
  });

  it("POST /mock/pos/scan + /mock/pos/checkout simulates barcode scan checkout", async () => {
    const scanReq = new Request("http://localhost/api/mock/pos/scan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ barcode: "850000000001" })
    });

    const scanRes = await posScanPOST(scanReq as any);
    expect(scanRes.status).toBe(200);
    const scanBody = await json(scanRes);
    PosScanResponseSchema.parse(scanBody);

    const checkoutReq = new Request("http://localhost/api/mock/pos/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        terminalId: "TERM_01",
        storeId: "STORE_NYC_001",
        customerId: "CUST_1001",
        fulfillmentMethod: "click_and_collect",
        cart: [{ barcode: "850000000001", qty: 1 }],
        payment: { type: "card", cardNumber: "4111111111111111" }
      })
    });

    const checkoutRes = await posCheckoutPOST(checkoutReq as any);
    expect(checkoutRes.status).toBe(200);
    const checkoutBody = await json(checkoutRes);

    const schema = apiOkSchema(
      z.object({
        orderId: z.string(),
        storeId: z.string(),
        payment: z.object({ authorizationId: z.string(), captureId: z.string() }).passthrough()
      }).passthrough()
    );
    expect(schema.safeParse(checkoutBody).success).toBe(true);
  });
});

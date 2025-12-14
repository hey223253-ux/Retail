import { beforeEach, describe, expect, it, vi } from "vitest";

import { runInventoryAgent } from "../app/lib/ops/inventoryAgent";
import { resetInventoryMock } from "../app/lib/ops/inventoryMock";
import { runPaymentAgent } from "../app/lib/ops/paymentAgent";
import { resetPaymentMock } from "../app/lib/ops/paymentMock";
import { resetFulfillmentMock, reservePickupWindow } from "../app/lib/ops/fulfillmentMock";
import { runOpsPipelineSafe } from "../app/lib/ops/pipeline";

import * as paymentMock from "../app/lib/ops/paymentMock";
import * as fulfillmentMock from "../app/lib/ops/fulfillmentMock";

describe("operations agents suite", () => {
  beforeEach(() => {
    resetInventoryMock();
    resetPaymentMock();
    resetFulfillmentMock();
  });

  it("runs a successful journey (reserve -> payment -> fulfillment)", () => {
    const redeemSpy = vi.spyOn(paymentMock, "redeemGiftCard");
    const chargeSpy = vi.spyOn(paymentMock, "chargeSavedCard");
    const pickupSpy = vi.spyOn(fulfillmentMock, "reservePickupWindow");
    const notifyStoreSpy = vi.spyOn(fulfillmentMock, "notifyStore");

    const result = runOpsPipelineSafe({
      orderId: "ord_1",
      customerZip: "60601",
      items: [
        { sku: "SKU-TSHIRT", quantity: 1 },
        { sku: "SKU-SHOES", quantity: 1 },
      ],
      payment: {
        amount: 60,
        currency: "USD",
        methods: [
          { type: "GIFT_CARD", giftCardNumber: "GC-25", pin: "1234" },
          { type: "SAVED_CARD", savedCardId: "card-ok" },
        ],
      },
      requestedPickupDateISO: "2026-01-10",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.inventory.recommendation.channel).toBe("IN_STORE_PICKUP");
    expect(result.data.inventory.allocations).toHaveLength(1);
    expect(result.data.inventory.allocations[0]?.reservationId).toBe("rsv_1");

    expect(result.data.payment.status).toBe("SUCCESS");
    expect(redeemSpy).toHaveBeenCalledTimes(1);
    expect(chargeSpy).toHaveBeenCalledTimes(1);

    expect(result.data.fulfillment?.status).toBe("CONFIRMED");
    expect(pickupSpy).toHaveBeenCalledTimes(1);
    expect(notifyStoreSpy).toHaveBeenCalledTimes(1);

    const record = result.data.fulfillment?.records[0];
    expect(record?.type).toBe("PICKUP");
    expect(record?.trackingReference.startsWith("trk_")).toBe(true);
  });

  it("supports split inventory allocations when no single location can fulfill", () => {
    const res = runInventoryAgent({
      customerZip: "10001",
      items: [{ sku: "SKU-SHOES", quantity: 10 }],
      allowSplit: true,
    });

    expect(res.outOfStock).toEqual([]);
    expect(res.allocations.length).toBeGreaterThan(1);
    expect(res.recommendation.channel).toBe("SHIP_TO_HOME");
  });

  it("retries a flaky payment method and succeeds", () => {
    const res = runPaymentAgent({
      orderId: "ord_2",
      amount: 20,
      currency: "USD",
      maxRetriesPerMethod: 2,
      methods: [{ type: "SAVED_CARD", savedCardId: "card-flaky" }],
    });

    expect(res.status).toBe("SUCCESS");
    expect(res.attempts).toHaveLength(2);
    expect(res.attempts[0]?.status).toBe("DECLINED");
    expect(res.attempts[1]?.status).toBe("SUCCESS");
  });

  it("returns a conversation-safe inventory failure when out of stock", () => {
    const result = runOpsPipelineSafe({
      orderId: "ord_3",
      customerZip: "60601",
      items: [{ sku: "SKU-SHOES", quantity: 100 }],
      payment: {
        amount: 10,
        currency: "USD",
        methods: [{ type: "SAVED_CARD", savedCardId: "card-ok" }],
      },
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.stage).toBe("INVENTORY");
    expect(result.error.code).toBe("OUT_OF_STOCK");
    expect(result.error.safeMessage.length).toBeGreaterThan(10);
  });

  it("fails fulfillment with slot unavailable and provides a safe message", () => {
    // Consume the only pickup window for Chicago store
    reservePickupWindow({ orderId: "seed", storeId: "store-chi-1" });

    const result = runOpsPipelineSafe({
      orderId: "ord_4",
      customerZip: "60601",
      items: [{ sku: "SKU-SHOES", quantity: 1 }],
      payment: {
        amount: 10,
        currency: "USD",
        methods: [{ type: "SAVED_CARD", savedCardId: "card-ok" }],
      },
      requestedPickupDateISO: "2026-01-10",
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.stage).toBe("FULFILLMENT");
    expect(result.error.code).toBe("SLOT_UNAVAILABLE");
    expect(result.error.safeMessage.toLowerCase()).toContain("pickup");
  });
});

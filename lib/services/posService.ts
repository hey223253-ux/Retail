import { MockServiceError } from "@/lib/services/mockError";
import { withSimulation } from "@/lib/services/simulate";
import type { FulfillmentMethod, PaymentMethodInput, Product, SimulationOptions } from "@/lib/services/types";
import { getProductByBarcode, getProductBySku } from "@/lib/services/catalogService";
import { reserveInventory } from "@/lib/services/inventoryService";
import { applyLoyalty, type ApplyLoyaltyResult } from "@/lib/services/loyaltyPromotionsService";
import { authorizePayment, capturePayment } from "@/lib/services/paymentGatewayStub";

export const scanBarcode = async (
  args: { barcode: string },
  options?: SimulationOptions
): Promise<{ barcode: string; product: Product; scannedAt: string }> =>
  withSimulation(options, async () => {
    const barcode = args.barcode.trim();
    if (!barcode) {
      throw new MockServiceError({ code: "BARCODE_REQUIRED", status: 400, message: "barcode is required" });
    }

    const product = await getProductByBarcode(barcode, { latencyMs: 0, errorRate: 0 });
    return { barcode, product, scannedAt: new Date().toISOString() };
  });

export type PosCheckoutInput = {
  terminalId: string;
  storeId: string;
  customerId?: string;
  fulfillmentMethod?: FulfillmentMethod;
  cart: Array<{ barcode?: string; sku?: string; qty: number }>;
  couponCodes?: string[];
  redeemPoints?: number;
  payment: PaymentMethodInput;
  simulate?: {
    paymentFailureCode?: "insufficient_funds" | "do_not_honor" | "upi_timeout" | "gift_card_insufficient_balance";
  };
};

export const checkout = async (
  input: PosCheckoutInput,
  options?: SimulationOptions
): Promise<{
  orderId: string;
  storeId: string;
  terminalId: string;
  fulfillmentMethod: FulfillmentMethod;
  items: Array<{ sku: string; barcode?: string; qty: number; unitPrice: number }>;
  pricing?: ApplyLoyaltyResult;
  inventoryReservations: Array<{ reservationId: string; sku: string; locationId: string; qty: number }>;
  payment: { authorizationId: string; captureId: string; amount: number; currency: string };
  createdAt: string;
}> =>
  withSimulation(options, async () => {
    const orderId = `pos_${Math.random().toString(36).slice(2, 10)}`;
    const fulfillmentMethod: FulfillmentMethod = input.fulfillmentMethod ?? "click_and_collect";

    if (!input.storeId) {
      throw new MockServiceError({ code: "STORE_REQUIRED", status: 400, message: "storeId is required" });
    }

    if (!Array.isArray(input.cart) || input.cart.length === 0) {
      throw new MockServiceError({ code: "EMPTY_CART", status: 400, message: "cart must have at least 1 item" });
    }

    const resolvedItems: Array<{ sku: string; barcode?: string; qty: number; unitPrice: number }> = [];

    for (const line of input.cart) {
      const qty = Number(line.qty);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new MockServiceError({ code: "INVALID_QTY", status: 400, message: "qty must be a positive number" });
      }

      if (line.barcode) {
        const scanned = await scanBarcode({ barcode: line.barcode }, { latencyMs: 0, errorRate: 0 });
        const unitPrice = scanned.product.price.sale ?? scanned.product.price.list;
        resolvedItems.push({ sku: scanned.product.sku, barcode: line.barcode, qty, unitPrice });
        continue;
      }

      if (line.sku) {
        const product = await getProductBySku(line.sku, { latencyMs: 0, errorRate: 0 });
        const unitPrice = product.price.sale ?? product.price.list;
        resolvedItems.push({ sku: product.sku, qty, unitPrice });
        continue;
      }

      throw new MockServiceError({ code: "CART_LINE_INVALID", status: 400, message: "each cart line needs barcode or sku" });
    }

    const inventoryReservations: Array<{ reservationId: string; sku: string; locationId: string; qty: number }> = [];

    const inventoryLocationId = fulfillmentMethod === "ship_to_home" ? "DC_ONLINE_01" : input.storeId;

    for (const item of resolvedItems) {
      if (item.sku.startsWith("GIFT-CARD")) continue;

      const reservation = await reserveInventory(
        { sku: item.sku, locationId: inventoryLocationId, qty: item.qty },
        { latencyMs: 0, errorRate: 0 }
      );
      inventoryReservations.push(reservation);
    }

    const pricing = input.customerId
      ? await applyLoyalty(
          {
            customerId: input.customerId,
            items: resolvedItems.map((i) => ({ sku: i.sku, qty: i.qty, unitPrice: i.unitPrice })),
            couponCodes: input.couponCodes,
            redeemPoints: input.redeemPoints,
            fulfillmentMethod
          },
          { latencyMs: 0, errorRate: 0 }
        )
      : undefined;

    const amount = pricing ? pricing.breakdown.total : resolvedItems.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);

    const authorization = await authorizePayment(
      {
        amount,
        method: input.payment,
        simulate: input.simulate?.paymentFailureCode ? { forceFailureCode: input.simulate.paymentFailureCode } : undefined
      },
      { latencyMs: 0, errorRate: 0 }
    );

    const capture = await capturePayment({ authorizationId: authorization.authorizationId, amount }, { latencyMs: 0, errorRate: 0 });

    return {
      orderId,
      storeId: input.storeId,
      terminalId: input.terminalId,
      fulfillmentMethod,
      items: resolvedItems,
      pricing,
      inventoryReservations,
      payment: {
        authorizationId: authorization.authorizationId,
        captureId: capture.captureId,
        amount: capture.amount,
        currency: capture.currency
      },
      createdAt: new Date().toISOString()
    };
  });

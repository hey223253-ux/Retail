import { normalizeOpsError, OpsError } from "./errors";
import { runFulfillmentAgent } from "./fulfillmentAgent";
import { runInventoryAgent } from "./inventoryAgent";
import { runPaymentAgent } from "./paymentAgent";
import type {
  FulfillmentAgentResponse,
  InventoryAgentResponse,
  OpsPipelineRequest,
  OpsPipelineResponse,
  PaymentAgentResponse,
} from "./types";

export type OpsPipelineStage = "INVENTORY" | "PAYMENT" | "FULFILLMENT";

export type OpsPipelineSafeResult =
  | {
      ok: true;
      data: OpsPipelineResponse;
    }
  | {
      ok: false;
      stage: OpsPipelineStage;
      error: {
        code: string;
        safeMessage: string;
        details?: Record<string, unknown>;
      };
      partial?: {
        inventory?: InventoryAgentResponse;
        payment?: PaymentAgentResponse;
        fulfillment?: FulfillmentAgentResponse;
      };
    };

export function runOpsPipeline(request: OpsPipelineRequest): OpsPipelineResponse {
  const inventory = runInventoryAgent({
    items: request.items,
    customerZip: request.customerZip,
  });

  const payment = runPaymentAgent({
    ...request.payment,
    orderId: request.orderId,
  });

  if (payment.status !== "SUCCESS") {
    return { inventory, payment };
  }

  const fulfillment = runFulfillmentAgent({
    orderId: request.orderId,
    customerZip: request.customerZip,
    channel: inventory.recommendation.channel,
    allocations: inventory.allocations,
    requestedDeliveryDateISO: request.requestedDeliveryDateISO,
    requestedPickupDateISO: request.requestedPickupDateISO,
  });

  return { inventory, payment, fulfillment };
}

export function runOpsPipelineSafe(request: OpsPipelineRequest): OpsPipelineSafeResult {
  let inventory: InventoryAgentResponse | undefined;
  let payment: PaymentAgentResponse | undefined;
  let fulfillment: FulfillmentAgentResponse | undefined;

  try {
    inventory = runInventoryAgent({ items: request.items, customerZip: request.customerZip });
  } catch (err) {
    const e = normalizeOpsError(err);
    return {
      ok: false,
      stage: "INVENTORY",
      error: { code: e.code, safeMessage: e.safeMessage, details: e.details },
    };
  }

  try {
    payment = runPaymentAgent({ ...request.payment, orderId: request.orderId });
  } catch (err) {
    const e = normalizeOpsError(err);
    return {
      ok: false,
      stage: "PAYMENT",
      error: { code: e.code, safeMessage: e.safeMessage, details: e.details },
      partial: { inventory },
    };
  }

  if (payment.status !== "SUCCESS") {
    return {
      ok: true,
      data: { inventory, payment },
    };
  }

  try {
    fulfillment = runFulfillmentAgent({
      orderId: request.orderId,
      customerZip: request.customerZip,
      channel: inventory.recommendation.channel,
      allocations: inventory.allocations,
      requestedDeliveryDateISO: request.requestedDeliveryDateISO,
      requestedPickupDateISO: request.requestedPickupDateISO,
    });
  } catch (err) {
    const e = normalizeOpsError(err);
    return {
      ok: false,
      stage: "FULFILLMENT",
      error: { code: e.code, safeMessage: e.safeMessage, details: e.details },
      partial: { inventory, payment },
    };
  }

  return {
    ok: true,
    data: { inventory, payment, fulfillment },
  };
}

export function assertPaymentReady(payment: PaymentAgentResponse): void {
  if (payment.status === "SUCCESS") return;

  throw new OpsError({
    code: "PAYMENT_METHOD_UNAVAILABLE",
    message: "Payment not completed",
    safeMessage:
      "Payment isn’t complete yet. Once it’s confirmed, I can schedule delivery or pickup.",
    httpStatus: 409,
    details: { status: payment.status },
  });
}

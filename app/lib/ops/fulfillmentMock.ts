import { OpsError } from "./errors";

export type ReservedSlot = {
  startISO: string;
  endISO: string;
};

type DeliveryReservationResult = {
  status: "CONFIRMED" | "DECLINED";
  fulfillmentId: string;
  slot?: ReservedSlot;
  failureCode?: string;
};

type PickupReservationResult = {
  status: "CONFIRMED" | "DECLINED";
  fulfillmentId: string;
  slot?: ReservedSlot;
  failureCode?: string;
};

type FulfillmentStatusRecord = {
  fulfillmentId: string;
  status: "CONFIRMED" | "PENDING" | "FAILED";
  updatedAtISO: string;
};

let fulfillmentCounter = 0;
let notificationCounter = 0;

const deliverySlotsByZip = new Map<string, ReservedSlot[]>();
const pickupWindowsByStore = new Map<string, ReservedSlot[]>();
const statusByFulfillmentId = new Map<string, FulfillmentStatusRecord>();

function nextFulfillmentId(prefix: string): string {
  return `${prefix}_${++fulfillmentCounter}`;
}

function nextNotificationId(prefix: string): string {
  return `${prefix}_${++notificationCounter}`;
}

export function resetFulfillmentMock(): void {
  fulfillmentCounter = 0;
  notificationCounter = 0;
  deliverySlotsByZip.clear();
  pickupWindowsByStore.clear();
  statusByFulfillmentId.clear();

  deliverySlotsByZip.set("10001", [
    { startISO: "2026-01-10T10:00:00.000Z", endISO: "2026-01-10T12:00:00.000Z" },
    { startISO: "2026-01-10T14:00:00.000Z", endISO: "2026-01-10T16:00:00.000Z" },
  ]);

  deliverySlotsByZip.set("94105", [
    { startISO: "2026-01-10T09:00:00.000Z", endISO: "2026-01-10T11:00:00.000Z" },
  ]);

  pickupWindowsByStore.set("store-nyc-1", [
    { startISO: "2026-01-10T09:00:00.000Z", endISO: "2026-01-10T19:00:00.000Z" },
  ]);

  pickupWindowsByStore.set("store-chi-1", [
    { startISO: "2026-01-10T10:00:00.000Z", endISO: "2026-01-10T18:00:00.000Z" },
  ]);

  pickupWindowsByStore.set("store-sf-1", [
    { startISO: "2026-01-10T10:00:00.000Z", endISO: "2026-01-10T18:00:00.000Z" },
  ]);
}

function consumeSlot(slots: ReservedSlot[], requestedDateISO?: string): ReservedSlot | undefined {
  if (slots.length === 0) return undefined;

  if (!requestedDateISO) return slots.shift();

  const requestedDate = requestedDateISO.slice(0, 10);
  const idx = slots.findIndex((s) => s.startISO.slice(0, 10) === requestedDate);
  if (idx === -1) return undefined;

  const [slot] = slots.splice(idx, 1);
  return slot;
}

export function reserveDeliverySlot(params: {
  orderId: string;
  customerZip: string;
  requestedDeliveryDateISO?: string;
}): DeliveryReservationResult {
  if (!params.orderId) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: "orderId is required",
      safeMessage: "Please confirm the order reference before scheduling delivery.",
      httpStatus: 400,
    });
  }

  const slots = deliverySlotsByZip.get(params.customerZip) ?? [];
  const slot = consumeSlot(slots, params.requestedDeliveryDateISO);
  deliverySlotsByZip.set(params.customerZip, slots);

  if (!slot) {
    return {
      status: "DECLINED",
      fulfillmentId: nextFulfillmentId("del"),
      failureCode: "SLOT_UNAVAILABLE",
    };
  }

  const fulfillmentId = nextFulfillmentId("del");
  statusByFulfillmentId.set(fulfillmentId, {
    fulfillmentId,
    status: "CONFIRMED",
    updatedAtISO: new Date().toISOString(),
  });

  return { status: "CONFIRMED", fulfillmentId, slot };
}

export function reservePickupWindow(params: {
  orderId: string;
  storeId: string;
  requestedPickupDateISO?: string;
}): PickupReservationResult {
  const windows = pickupWindowsByStore.get(params.storeId) ?? [];
  const slot = consumeSlot(windows, params.requestedPickupDateISO);
  pickupWindowsByStore.set(params.storeId, windows);

  if (!slot) {
    return {
      status: "DECLINED",
      fulfillmentId: nextFulfillmentId("pup"),
      failureCode: "PICKUP_WINDOW_UNAVAILABLE",
    };
  }

  const fulfillmentId = nextFulfillmentId("pup");
  statusByFulfillmentId.set(fulfillmentId, {
    fulfillmentId,
    status: "CONFIRMED",
    updatedAtISO: new Date().toISOString(),
  });

  return { status: "CONFIRMED", fulfillmentId, slot };
}

export function notifyLogistics(params: {
  fulfillmentId: string;
  message: string;
}): { notificationId: string } {
  if (!params.message) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: "message is required",
      safeMessage: "Unable to notify logistics. Please try again.",
      httpStatus: 400,
    });
  }

  return { notificationId: nextNotificationId("log") };
}

export function notifyStore(params: {
  fulfillmentId: string;
  storeId: string;
  message: string;
}): { notificationId: string } {
  if (!params.storeId) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: "storeId is required",
      safeMessage: "Unable to notify the store. Please try again.",
      httpStatus: 400,
    });
  }

  return { notificationId: nextNotificationId("store") };
}

export function getFulfillmentStatus(fulfillmentId: string): FulfillmentStatusRecord | undefined {
  return statusByFulfillmentId.get(fulfillmentId);
}

resetFulfillmentMock();

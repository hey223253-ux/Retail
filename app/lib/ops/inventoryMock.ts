import { defaultLocations } from "./data";
import { OpsError } from "./errors";
import type { Location, OrderItem } from "./types";

type ReservationRecord = {
  reservationId: string;
  locationId: string;
  items: OrderItem[];
  createdAtISO: string;
};

let reservationCounter = 0;

const inventoryState = new Map<string, Record<string, number>>();
const reservationState = new Map<string, ReservationRecord>();

function ensureInitialized(): void {
  if (inventoryState.size > 0) return;

  for (const loc of defaultLocations) {
    inventoryState.set(loc.id, { ...loc.inventory });
  }
}

export function resetInventoryMock(): void {
  inventoryState.clear();
  reservationState.clear();
  reservationCounter = 0;
  ensureInitialized();
}

export function listLocationsWithLiveInventory(): Location[] {
  ensureInitialized();

  return defaultLocations.map((loc) => ({
    ...loc,
    inventory: { ...(inventoryState.get(loc.id) ?? {}) },
  }));
}

export function reserveInventory(params: {
  locationId: string;
  items: OrderItem[];
}): { reservationId: string } {
  ensureInitialized();

  const current = inventoryState.get(params.locationId);
  if (!current) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: `Unknown locationId: ${params.locationId}`,
      safeMessage: "We couldn’t verify stock for one of the locations. Please try again.",
      httpStatus: 400,
    });
  }

  const shortages: Array<{ sku: string; requested: number; available: number }> = [];

  for (const item of params.items) {
    const available = current[item.sku] ?? 0;
    if (available < item.quantity) {
      shortages.push({
        sku: item.sku,
        requested: item.quantity,
        available,
      });
    }
  }

  if (shortages.length > 0) {
    throw new OpsError({
      code: "OUT_OF_STOCK",
      message: "Insufficient stock to reserve",
      safeMessage:
        "Some items are no longer available in the selected location. I can help find an alternative option.",
      httpStatus: 409,
      details: { shortages },
    });
  }

  for (const item of params.items) {
    current[item.sku] = (current[item.sku] ?? 0) - item.quantity;
  }

  const reservationId = `rsv_${++reservationCounter}`;
  reservationState.set(reservationId, {
    reservationId,
    locationId: params.locationId,
    items: params.items,
    createdAtISO: new Date().toISOString(),
  });

  return { reservationId };
}

export function getReservation(reservationId: string): ReservationRecord | undefined {
  ensureInitialized();
  return reservationState.get(reservationId);
}

resetInventoryMock();

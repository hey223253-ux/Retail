import { inventory as inventoryFixtures, locations } from "@/lib/services/mockData";
import { MockServiceError } from "@/lib/services/mockError";
import { withSimulation } from "@/lib/services/simulate";
import type { InventoryLocationRecord, SimulationOptions } from "@/lib/services/types";

type Reservation = {
  reservationId: string;
  sku: string;
  locationId: string;
  qty: number;
  createdAt: string;
};

const reservedAdjustments = new Map<string, number>();
const reservations = new Map<string, Reservation>();

const keyOf = (sku: string, locationId: string) => `${sku}::${locationId}`;

const getAdjustment = (sku: string, locationId: string) => reservedAdjustments.get(keyOf(sku, locationId)) ?? 0;

const computeAvailable = (record: InventoryLocationRecord, sku: string) => {
  const adjustedReserved = record.reserved + getAdjustment(sku, record.locationId);
  return {
    ...record,
    reserved: adjustedReserved,
    available: Math.max(0, record.onHand - adjustedReserved)
  };
};

export const getInventory = async (
  args: { sku: string; locationId?: string },
  options?: SimulationOptions
): Promise<{
  sku: string;
  byLocation: Array<InventoryLocationRecord & { available: number; location?: (typeof locations)[number] }>;
}> =>
  withSimulation(options, async () => {
    const skuRecord = inventoryFixtures.find((r) => r.sku === args.sku);
    if (!skuRecord) {
      throw new MockServiceError({
        code: "INVENTORY_SKU_NOT_FOUND",
        status: 404,
        message: `No inventory fixture for sku: ${args.sku}`
      });
    }

    let byLocation = skuRecord.locations.map((l) => ({
      ...computeAvailable(l, args.sku),
      location: locations.find((loc) => loc.id === l.locationId)
    }));

    if (args.locationId) {
      byLocation = byLocation.filter((l) => l.locationId === args.locationId);
    }

    return { sku: args.sku, byLocation };
  });

export const reserveInventory = async (
  args: { sku: string; locationId: string; qty: number; reservationId?: string },
  options?: SimulationOptions
): Promise<Reservation> =>
  withSimulation(options, async () => {
    const qty = Number(args.qty);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new MockServiceError({
        code: "INVALID_QTY",
        status: 400,
        message: "qty must be a positive number"
      });
    }

    const skuRecord = inventoryFixtures.find((r) => r.sku === args.sku);
    if (!skuRecord) {
      throw new MockServiceError({
        code: "INVENTORY_SKU_NOT_FOUND",
        status: 404,
        message: `No inventory fixture for sku: ${args.sku}`
      });
    }

    const loc = skuRecord.locations.find((l) => l.locationId === args.locationId);
    if (!loc) {
      throw new MockServiceError({
        code: "INVENTORY_LOCATION_NOT_FOUND",
        status: 404,
        message: `No inventory for sku ${args.sku} at location ${args.locationId}`
      });
    }

    const available = computeAvailable(loc, args.sku).available;
    if (available < qty) {
      throw new MockServiceError({
        code: "OUT_OF_STOCK",
        status: 409,
        message: `Insufficient stock for ${args.sku} at ${args.locationId}`,
        details: { available, requested: qty }
      });
    }

    const reservationId = args.reservationId ?? `resv_${Math.random().toString(36).slice(2, 10)}`;
    const reservation: Reservation = {
      reservationId,
      sku: args.sku,
      locationId: args.locationId,
      qty,
      createdAt: new Date().toISOString()
    };

    reservedAdjustments.set(keyOf(args.sku, args.locationId), getAdjustment(args.sku, args.locationId) + qty);
    reservations.set(reservationId, reservation);

    return reservation;
  });

export const getReservation = async (reservationId: string, options?: SimulationOptions): Promise<Reservation | null> =>
  withSimulation(options, async () => reservations.get(reservationId) ?? null);

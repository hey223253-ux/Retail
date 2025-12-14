import { fulfillmentSlots } from "@/lib/services/mockData";
import { MockServiceError } from "@/lib/services/mockError";
import { withSimulation } from "@/lib/services/simulate";
import type { FulfillmentMethod, FulfillmentSlot, SimulationOptions } from "@/lib/services/types";

type SlotReservation = {
  reservationId: string;
  slotId: string;
  orderId?: string;
  createdAt: string;
};

const slotReservedCounts = new Map<string, number>();
const slotReservations = new Map<string, SlotReservation>();

const getReserved = (slotId: string) => slotReservedCounts.get(slotId) ?? 0;

export const listFulfillmentSlots = async (
  args: { method?: FulfillmentMethod; locationId?: string } = {},
  options?: SimulationOptions
): Promise<Array<FulfillmentSlot & { remaining: number }>> =>
  withSimulation(options, async () => {
    let results = fulfillmentSlots;

    if (args.method) results = results.filter((s) => s.method === args.method);
    if (args.locationId) results = results.filter((s) => s.locationId === args.locationId);

    return results.map((s) => {
      const remaining = Math.max(0, s.capacity - getReserved(s.slotId));
      return { ...s, remaining };
    });
  });

export const reserveFulfillmentSlot = async (
  args: { slotId: string; orderId?: string; reservationId?: string },
  options?: SimulationOptions
): Promise<SlotReservation & { slot: FulfillmentSlot & { remaining: number } }> =>
  withSimulation(options, async () => {
    const slot = fulfillmentSlots.find((s) => s.slotId === args.slotId);
    if (!slot) {
      throw new MockServiceError({ code: "SLOT_NOT_FOUND", status: 404, message: "Unknown slotId" });
    }

    const reserved = getReserved(slot.slotId);
    const remaining = Math.max(0, slot.capacity - reserved);
    if (remaining <= 0) {
      throw new MockServiceError({
        code: "SLOT_UNAVAILABLE",
        status: 409,
        message: "No remaining capacity for this slot",
        details: { slotId: slot.slotId }
      });
    }

    slotReservedCounts.set(slot.slotId, reserved + 1);

    const reservationId = args.reservationId ?? `slotres_${Math.random().toString(36).slice(2, 10)}`;
    const reservation: SlotReservation = {
      reservationId,
      slotId: slot.slotId,
      orderId: args.orderId,
      createdAt: new Date().toISOString()
    };

    slotReservations.set(reservationId, reservation);

    return { reservationId, slotId: slot.slotId, orderId: args.orderId, createdAt: reservation.createdAt, slot: { ...slot, remaining: remaining - 1 } };
  });

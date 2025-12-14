import { OpsError } from "./errors";
import { notifyLogistics, notifyStore, reserveDeliverySlot, reservePickupWindow } from "./fulfillmentMock";
import type { FulfillmentAgentRequest, FulfillmentAgentResponse, FulfillmentRecord, InventoryAllocation } from "./types";

function groupAllocationsByLocation(allocations: InventoryAllocation[]): InventoryAllocation[] {
  return allocations
    .slice()
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export function runFulfillmentAgent(request: FulfillmentAgentRequest): FulfillmentAgentResponse {
  if (!request.orderId) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: "orderId is required",
      safeMessage: "Please confirm the order reference before scheduling fulfillment.",
      httpStatus: 400,
    });
  }

  if (!request.customerZip) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: "customerZip is required",
      safeMessage: "Please share your ZIP/postal code so I can schedule delivery or pickup.",
      httpStatus: 400,
    });
  }

  if (!Array.isArray(request.allocations) || request.allocations.length === 0) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: "allocations are required",
      safeMessage: "I couldn’t find reserved inventory to fulfill. Please try again.",
      httpStatus: 400,
    });
  }

  const allocations = groupAllocationsByLocation(request.allocations);
  const records: FulfillmentRecord[] = [];

  for (const allocation of allocations) {
    if (allocation.locationType === "WAREHOUSE") {
      const res = reserveDeliverySlot({
        orderId: request.orderId,
        customerZip: request.customerZip,
        requestedDeliveryDateISO: request.requestedDeliveryDateISO,
      });

      const fallbackRes =
        res.status === "DECLINED"
          ? reserveDeliverySlot({
              orderId: request.orderId,
              customerZip: request.customerZip,
            })
          : res;

      if (fallbackRes.status === "DECLINED" || !fallbackRes.slot) {
        throw new OpsError({
          code: "SLOT_UNAVAILABLE",
          message: "No delivery slots available",
          safeMessage:
            "Delivery slots are currently full. We can try a different day, or switch to store pickup if you prefer.",
          httpStatus: 409,
          details: { locationId: allocation.locationId },
        });
      }

      const logistics = notifyLogistics({
        fulfillmentId: fallbackRes.fulfillmentId,
        message: `Dispatch order ${request.orderId} from ${allocation.locationId} for ${fallbackRes.slot.startISO}.`,
      });

      records.push({
        fulfillmentId: fallbackRes.fulfillmentId,
        type: "DELIVERY",
        locationId: allocation.locationId,
        slot: fallbackRes.slot,
        status: "CONFIRMED",
        trackingReference: `trk_${logistics.notificationId}`,
      });

      continue;
    }

    const res = reservePickupWindow({
      orderId: request.orderId,
      storeId: allocation.locationId,
      requestedPickupDateISO: request.requestedPickupDateISO,
    });

    const fallbackRes =
      res.status === "DECLINED"
        ? reservePickupWindow({
            orderId: request.orderId,
            storeId: allocation.locationId,
          })
        : res;

    if (fallbackRes.status === "DECLINED" || !fallbackRes.slot) {
      throw new OpsError({
        code: "SLOT_UNAVAILABLE",
        message: "No pickup windows available",
        safeMessage:
          "Pickup windows are currently full at the selected store. We can try another store or switch to delivery.",
        httpStatus: 409,
        details: { storeId: allocation.locationId },
      });
    }

    const storeNotif = notifyStore({
      fulfillmentId: fallbackRes.fulfillmentId,
      storeId: allocation.locationId,
      message: `Reserve pickup for order ${request.orderId} in window ${fallbackRes.slot.startISO} - ${fallbackRes.slot.endISO}.`,
    });

    records.push({
      fulfillmentId: fallbackRes.fulfillmentId,
      type: "PICKUP",
      locationId: allocation.locationId,
      slot: fallbackRes.slot,
      status: "CONFIRMED",
      trackingReference: `trk_${storeNotif.notificationId}`,
    });
  }

  const multiple = records.length > 1;

  return {
    orderId: request.orderId,
    status: "CONFIRMED",
    records,
    salesInstructions: {
      customerMessage: multiple
        ? "Your order is confirmed and split into multiple fulfillments. I’ll share each delivery/pickup window next."
        : "Your order is confirmed. I’ll share your delivery or pickup window now.",
      internalNotes: records.map((r) => `Fulfillment confirmed: ${r.fulfillmentId} (${r.type})`),
    },
  };
}

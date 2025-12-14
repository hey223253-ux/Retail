import { estimateDistanceKmFromZip } from "./geo";
import { OpsError } from "./errors";
import { listLocationsWithLiveInventory, reserveInventory } from "./inventoryMock";
import type {
  FulfillmentChannel,
  InventoryAgentRequest,
  InventoryAgentResponse,
  InventoryChannelAvailability,
  InventoryLineAvailability,
  InventoryLocationSummary,
  Location,
  OrderItem,
} from "./types";

function summarizeLocation(params: {
  location: Location;
  customerZip: string;
  items: OrderItem[];
}): InventoryLocationSummary {
  const distanceKm = estimateDistanceKmFromZip({
    fromZip: params.customerZip,
    to: { lat: params.location.lat, lng: params.location.lng },
  });

  const lineAvailability: InventoryLineAvailability[] = params.items.map((item) => ({
    sku: item.sku,
    requested: item.quantity,
    available: Math.max(0, params.location.inventory[item.sku] ?? 0),
  }));

  const canFulfillAllItems = lineAvailability.every((l) => l.available >= l.requested);

  return {
    locationId: params.location.id,
    locationType: params.location.type,
    distanceKm,
    canFulfillAllItems,
    lineAvailability,
  };
}

function buildChannelAvailability(params: {
  channel: FulfillmentChannel;
  customerZip: string;
  items: OrderItem[];
  locations: Location[];
}): InventoryChannelAvailability {
  const eligible = params.locations.filter((loc) => {
    if (params.channel === "SHIP_TO_HOME") return loc.capabilities.shipToHome;
    if (params.channel === "CLICK_AND_COLLECT") return loc.capabilities.clickAndCollect;
    return loc.capabilities.inStorePickup;
  });

  const candidateLocations = eligible
    .map((location) => summarizeLocation({ location, customerZip: params.customerZip, items: params.items }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const available = candidateLocations.some((c) => c.canFulfillAllItems);

  return {
    channel: params.channel,
    available,
    candidateLocations,
  };
}

function chooseBestSingleLocation(params: {
  channelAvailability: InventoryChannelAvailability;
}): InventoryLocationSummary | undefined {
  return params.channelAvailability.candidateLocations.find((l) => l.canFulfillAllItems);
}

function sumAvailable(params: { locations: Location[]; sku: string }): number {
  return params.locations.reduce((sum, loc) => sum + (loc.inventory[params.sku] ?? 0), 0);
}

function allocateAcrossLocations(params: {
  items: OrderItem[];
  customerZip: string;
  locations: Location[];
  preferredLocationId?: string;
}): Array<{ location: Location; distanceKm: number; items: OrderItem[] }> {
  const locationsWithDistance = params.locations
    .map((location) => ({
      location,
      distanceKm: estimateDistanceKmFromZip({
        fromZip: params.customerZip,
        to: { lat: location.lat, lng: location.lng },
      }),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  if (params.preferredLocationId) {
    const idx = locationsWithDistance.findIndex((l) => l.location.id === params.preferredLocationId);
    if (idx > 0) {
      const [preferred] = locationsWithDistance.splice(idx, 1);
      locationsWithDistance.unshift(preferred);
    }
  }

  const allocations = new Map<string, { location: Location; distanceKm: number; items: OrderItem[] }>();

  for (const item of params.items) {
    let remaining = item.quantity;
    for (const { location, distanceKm } of locationsWithDistance) {
      const available = location.inventory[item.sku] ?? 0;
      if (available <= 0) continue;

      const take = Math.min(available, remaining);
      if (take <= 0) continue;

      remaining -= take;
      location.inventory[item.sku] = available - take;

      const existing = allocations.get(location.id);
      const alloc = existing ?? { location, distanceKm, items: [] };
      alloc.items.push({ sku: item.sku, quantity: take });
      allocations.set(location.id, alloc);

      if (remaining === 0) break;
    }

    if (remaining > 0) {
      throw new OpsError({
        code: "OUT_OF_STOCK",
        message: `Insufficient total stock for ${item.sku}`,
        safeMessage:
          "One or more items are currently out of stock. I can help you choose an alternative item or notify you when it’s back.",
        httpStatus: 409,
        details: {
          sku: item.sku,
          requested: item.quantity,
        },
      });
    }
  }

  return Array.from(allocations.values()).sort((a, b) => a.distanceKm - b.distanceKm);
}

export function runInventoryAgent(request: InventoryAgentRequest): InventoryAgentResponse {
  if (!request.customerZip || request.customerZip.trim().length < 3) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: "customerZip is required",
      safeMessage: "Please share your delivery or pickup ZIP/postal code so I can check availability.",
      httpStatus: 400,
    });
  }

  if (!Array.isArray(request.items) || request.items.length === 0) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: "items are required",
      safeMessage: "Please share which items you’d like to order so I can check availability.",
      httpStatus: 400,
    });
  }

  for (const item of request.items) {
    if (!item.sku || item.quantity <= 0) {
      throw new OpsError({
        code: "BAD_REQUEST",
        message: "Invalid item payload",
        safeMessage: "Please confirm the item and quantity so I can check stock.",
        httpStatus: 400,
      });
    }
  }

  const allowSplit = request.allowSplit ?? true;

  const liveLocations = listLocationsWithLiveInventory();

  const shipAvailability = buildChannelAvailability({
    channel: "SHIP_TO_HOME",
    customerZip: request.customerZip,
    items: request.items,
    locations: liveLocations,
  });

  const clickAvailability = buildChannelAvailability({
    channel: "CLICK_AND_COLLECT",
    customerZip: request.customerZip,
    items: request.items,
    locations: liveLocations,
  });

  const pickupAvailability = buildChannelAvailability({
    channel: "IN_STORE_PICKUP",
    customerZip: request.customerZip,
    items: request.items,
    locations: liveLocations,
  });

  const bestPickup = chooseBestSingleLocation({ channelAvailability: pickupAvailability });
  const bestClick = chooseBestSingleLocation({ channelAvailability: clickAvailability });
  const bestShip = chooseBestSingleLocation({ channelAvailability: shipAvailability });

  const rationale: string[] = [];

  const closePickupKmThreshold = 15;
  const clickKmThreshold = 50;

  let recommendation: InventoryAgentResponse["recommendation"]; 
  let allocations: InventoryAgentResponse["allocations"] = [];

  const outOfStock: InventoryLineAvailability[] = request.items
    .map((item) => ({
      sku: item.sku,
      requested: item.quantity,
      available: sumAvailable({ locations: liveLocations, sku: item.sku }),
    }))
    .filter((line) => line.available < line.requested);

  if (outOfStock.length > 0) {
    throw new OpsError({
      code: "OUT_OF_STOCK",
      message: "Order contains out-of-stock items",
      safeMessage:
        "Some items are currently out of stock for your location. I can help you choose an alternative or try a different fulfillment option.",
      httpStatus: 409,
      details: { outOfStock },
    });
  }

  if (bestPickup && bestPickup.distanceKm <= closePickupKmThreshold) {
    recommendation = {
      channel: "IN_STORE_PICKUP",
      rationale: [
        `All items are available at a nearby store (${bestPickup.distanceKm.toFixed(1)} km away).`,
        "In-store pickup avoids delivery wait times.",
      ],
    };

    const reservation = reserveInventory({
      locationId: bestPickup.locationId,
      items: request.items,
    });

    allocations = [
      {
        locationId: bestPickup.locationId,
        locationType: bestPickup.locationType,
        distanceKm: bestPickup.distanceKm,
        items: request.items,
        reservationId: reservation.reservationId,
      },
    ];
  } else if (bestClick && bestClick.distanceKm <= clickKmThreshold) {
    recommendation = {
      channel: "CLICK_AND_COLLECT",
      rationale: [
        `All items are available for click & collect at ${bestClick.distanceKm.toFixed(1)} km.`,
        "This option secures stock at the store while you travel.",
      ],
    };

    const reservation = reserveInventory({
      locationId: bestClick.locationId,
      items: request.items,
    });

    allocations = [
      {
        locationId: bestClick.locationId,
        locationType: bestClick.locationType,
        distanceKm: bestClick.distanceKm,
        items: request.items,
        reservationId: reservation.reservationId,
      },
    ];
  } else if (bestShip) {
    recommendation = {
      channel: "SHIP_TO_HOME",
      rationale: [
        `Stock is available for shipping from the closest warehouse (${bestShip.distanceKm.toFixed(1)} km).`,
        "Shipping is best when store pickup would require longer travel.",
      ],
    };

    const reservation = reserveInventory({
      locationId: bestShip.locationId,
      items: request.items,
    });

    allocations = [
      {
        locationId: bestShip.locationId,
        locationType: bestShip.locationType,
        distanceKm: bestShip.distanceKm,
        items: request.items,
        reservationId: reservation.reservationId,
      },
    ];
  } else if (allowSplit) {
    rationale.push("No single location can fulfill the full order; splitting across locations is required.");

    const warehouseLocations = liveLocations.filter((l) => l.capabilities.shipToHome);
    const storeLocations = liveLocations.filter(
      (l) => l.capabilities.clickAndCollect || l.capabilities.inStorePickup,
    );

    const canSplitFromWarehouses = request.items.every(
      (item) => sumAvailable({ locations: warehouseLocations, sku: item.sku }) >= item.quantity,
    );

    const canSplitFromStores = request.items.every(
      (item) => sumAvailable({ locations: storeLocations, sku: item.sku }) >= item.quantity,
    );

    let splitLocations: Location[];

    if (canSplitFromWarehouses) {
      splitLocations = warehouseLocations;
      rationale.push("Warehouses have enough combined stock; we’ll ship in multiple packages if needed.");
    } else if (canSplitFromStores) {
      splitLocations = storeLocations;
      rationale.push("Stores have enough combined stock; the order may require pickup from multiple stores.");
    } else {
      splitLocations = [...warehouseLocations, ...storeLocations];
      rationale.push("Stock is distributed across warehouses and stores; we’ll combine locations to fulfill everything.");
    }

    const splitAllocations = allocateAcrossLocations({
      items: request.items,
      customerZip: request.customerZip,
      locations: splitLocations
        .filter((l) => Object.values(l.inventory).some((qty) => qty > 0))
        .map((l) => ({ ...l, inventory: { ...l.inventory } })),
      preferredLocationId: request.preferredStoreId,
    });

    const reserved = splitAllocations.map((a) => ({
      ...a,
      reservationId: reserveInventory({ locationId: a.location.id, items: a.items }).reservationId,
    }));

    allocations = reserved.map((r) => ({
      locationId: r.location.id,
      locationType: r.location.type,
      distanceKm: r.distanceKm,
      items: r.items,
      reservationId: r.reservationId,
    }));

    const usesWarehouse = allocations.some((a) => a.locationType === "WAREHOUSE");
    const usesStore = allocations.some((a) => a.locationType === "STORE");

    recommendation = {
      channel: usesWarehouse && !usesStore ? "SHIP_TO_HOME" : "SPLIT",
      rationale: [
        ...rationale,
        allocations.length > 1
          ? `The order will be split across ${allocations.length} locations to secure stock.`
          : "We’ll reserve stock from the closest available location.",
      ],
    };
  } else {
    throw new OpsError({
      code: "OUT_OF_STOCK",
      message: "No single location can fulfill and splitting disabled",
      safeMessage:
        "I couldn’t find a single location that has everything available. Would you like to split the order or change items?",
      httpStatus: 409,
    });
  }

  const availabilityByChannel: InventoryAgentResponse["availabilityByChannel"] = {
    SHIP_TO_HOME: shipAvailability,
    CLICK_AND_COLLECT: clickAvailability,
    IN_STORE_PICKUP: pickupAvailability,
  };

  return {
    availabilityByChannel,
    recommendation,
    allocations,
    outOfStock: [],
  };
}

import type { Customer, FulfillmentSlot, InventorySkuRecord, Location, Product, PromotionRules } from "@/lib/services/types";

import customersRaw from "@/data/mock/customers.json";
import catalogRaw from "@/data/mock/catalog.json";
import inventoryRaw from "@/data/mock/inventory.json";
import locationsRaw from "@/data/mock/locations.json";
import promotionsRaw from "@/data/mock/promotions.json";
import slotsRaw from "@/data/mock/fulfillment_slots.json";

export const customers = customersRaw as Customer[];
export const catalog = catalogRaw as Product[];
export const inventory = inventoryRaw as InventorySkuRecord[];
export const locations = locationsRaw as Location[];
export const promotions = promotionsRaw as PromotionRules;
export const fulfillmentSlots = slotsRaw as FulfillmentSlot[];

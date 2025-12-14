import { catalog } from "@/lib/services/mockData";
import { MockServiceError } from "@/lib/services/mockError";
import { withSimulation } from "@/lib/services/simulate";
import type { Product, SimulationOptions } from "@/lib/services/types";

export const listProducts = async (
  args: { sku?: string; category?: string; q?: string; limit?: number } = {},
  options?: SimulationOptions
): Promise<Product[]> =>
  withSimulation(options, async () => {
    const q = args.q?.trim().toLowerCase();
    const category = args.category?.trim().toLowerCase();

    let results = catalog;

    if (args.sku) {
      results = results.filter((p) => p.sku === args.sku);
    }

    if (category) {
      results = results.filter((p) => p.category.toLowerCase() === category);
    }

    if (q) {
      results = results.filter((p) => {
        const haystack = [p.sku, p.name, p.brand, p.category, p.subcategory, ...p.tags]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      });
    }

    const limit = typeof args.limit === "number" && args.limit > 0 ? args.limit : undefined;
    return limit ? results.slice(0, limit) : results;
  });

export const getProductBySku = async (sku: string, options?: SimulationOptions): Promise<Product> =>
  withSimulation(options, async () => {
    const found = catalog.find((p) => p.sku === sku);
    if (!found) {
      throw new MockServiceError({
        code: "CATALOG_NOT_FOUND",
        status: 404,
        message: `Unknown sku: ${sku}`
      });
    }
    return found;
  });

export const getProductByBarcode = async (barcode: string, options?: SimulationOptions): Promise<Product> =>
  withSimulation(options, async () => {
    const found = catalog.find((p) => p.barcode === barcode);
    if (!found) {
      throw new MockServiceError({
        code: "BARCODE_NOT_FOUND",
        status: 404,
        message: `Unknown barcode: ${barcode}`
      });
    }
    return found;
  });

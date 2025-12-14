import { catalog, customers } from "@/lib/services/mockData";
import { withSimulation } from "@/lib/services/simulate";
import type { Product, SimulationOptions } from "@/lib/services/types";

const uniq = <T>(arr: T[]) => Array.from(new Set(arr));

export const getRecommendations = async (
  args: { customerId?: string; seedSku?: string; limit?: number } = {},
  options?: SimulationOptions
): Promise<{ recommendations: Product[]; rationale: string[] }> =>
  withSimulation(options, async () => {
    const limit = typeof args.limit === "number" && args.limit > 0 ? Math.min(20, args.limit) : 6;

    const rationale: string[] = [];

    const purchasedSkus = new Set<string>();
    const preferredCategories: string[] = [];

    if (args.customerId) {
      const customer = customers.find((c) => c.id === args.customerId);
      if (customer) {
        rationale.push(`Based on purchase history for ${customer.id}`);
        customer.purchaseHistory.forEach((o) => o.items.forEach((i) => purchasedSkus.add(i.sku)));
        preferredCategories.push(...customer.preferences.preferredCategories);
      }
    }

    if (args.seedSku) {
      const seed = catalog.find((p) => p.sku === args.seedSku);
      if (seed) {
        rationale.push(`Because you viewed ${seed.sku}`);
        preferredCategories.push(seed.category);
      }
    }

    const categories = uniq(preferredCategories.map((c) => c.toLowerCase()));

    let pool = catalog
      .filter((p) => !purchasedSkus.has(p.sku))
      .sort((a, b) => (b.rating.average - a.rating.average) || (b.rating.count - a.rating.count));

    if (categories.length > 0) {
      pool = pool
        .filter((p) => categories.includes(p.category.toLowerCase()))
        .concat(pool.filter((p) => !categories.includes(p.category.toLowerCase())));
    }

    return { recommendations: pool.slice(0, limit), rationale };
  });

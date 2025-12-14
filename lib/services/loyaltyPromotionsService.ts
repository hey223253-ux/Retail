import { catalog, customers, promotions } from "@/lib/services/mockData";
import { MockServiceError } from "@/lib/services/mockError";
import { withSimulation } from "@/lib/services/simulate";
import type { MoneyBreakdown, SimulationOptions } from "@/lib/services/types";

const round2 = (n: number) => Math.round(n * 100) / 100;

type LineItemInput = { sku: string; qty: number; unitPrice?: number };

export type ApplyLoyaltyInput = {
  customerId: string;
  items: LineItemInput[];
  couponCodes?: string[];
  redeemPoints?: number;
  fulfillmentMethod?: "ship_to_home" | "click_and_collect";
};

export type ApplyLoyaltyResult = {
  customerId: string;
  appliedTier: string;
  breakdown: MoneyBreakdown;
  appliedCoupons: Array<{ code: string; type: string; amount: number }>;
  rejectedCoupons: Array<{ code: string; reason: string }>;
};

const itemTotalForCouponEligibility = (items: Array<{ sku: string; qty: number; unitPrice: number }>,
  eligibleCategories: string[]) => {
  const eligibleSet = new Set(eligibleCategories.map((c) => c.toLowerCase()));
  return items
    .filter((i) => {
      const p = catalog.find((p0) => p0.sku === i.sku);
      return p ? eligibleSet.has(p.category.toLowerCase()) : false;
    })
    .reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
};

export const applyLoyalty = async (input: ApplyLoyaltyInput, options?: SimulationOptions): Promise<ApplyLoyaltyResult> =>
  withSimulation(options, async () => {
    const customer = customers.find((c) => c.id === input.customerId);
    if (!customer) {
      throw new MockServiceError({
        code: "CUSTOMER_NOT_FOUND",
        status: 404,
        message: `Unknown customerId: ${input.customerId}`
      });
    }

    const fulfillmentMethod = input.fulfillmentMethod ?? "ship_to_home";

    const normalizedItems = input.items.map((i) => {
      const qty = Number(i.qty);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new MockServiceError({ code: "INVALID_QTY", status: 400, message: "qty must be a positive number" });
      }

      const product = catalog.find((p) => p.sku === i.sku);
      if (!product) {
        throw new MockServiceError({ code: "CATALOG_NOT_FOUND", status: 404, message: `Unknown sku: ${i.sku}` });
      }

      const unitPrice = typeof i.unitPrice === "number" ? i.unitPrice : product.price.sale ?? product.price.list;
      return { sku: i.sku, qty, unitPrice };
    });

    const subtotal = round2(normalizedItems.reduce((sum, i) => sum + i.unitPrice * i.qty, 0));

    const tierRule = promotions.tiers.find((t) => t.tier === customer.loyalty.tier);
    const tierPercent = tierRule?.tierDiscountPercent ?? 0;

    const discountableSubtotal = round2(
      normalizedItems.reduce((sum, i) => {
        const p = catalog.find((p0) => p0.sku === i.sku);
        const isGiftCard = p?.category.toLowerCase() === "gift cards";
        return sum + (isGiftCard ? 0 : i.unitPrice * i.qty);
      }, 0)
    );

    const tierDiscountAmount = round2((discountableSubtotal * tierPercent) / 100);

    const couponsRequested = (input.couponCodes ?? []).map((c) => c.trim().toUpperCase()).filter(Boolean);
    const appliedCoupons: Array<{ code: string; type: string; amount: number }> = [];
    const rejectedCoupons: Array<{ code: string; reason: string }> = [];

    let couponDiscountTotal = 0;
    let shippingDiscounted = fulfillmentMethod === "ship_to_home" ? 5.99 : 0;

    const validCoupons = couponsRequested
      .map((code) => ({ code, def: promotions.coupons.find((c) => c.code === code) }))
      .filter((c) => {
        if (!c.def) {
          rejectedCoupons.push({ code: c.code, reason: "unknown_code" });
          return false;
        }
        return true;
      });

    const nonStackable = validCoupons.find((c) => c.def && !c.def.stackable);
    const couponsToApply = nonStackable ? [nonStackable] : validCoupons;

    const baseForMinSpend = subtotal - tierDiscountAmount;

    for (const { code, def } of couponsToApply) {
      if (!def) continue;

      if (baseForMinSpend < def.minSpend) {
        rejectedCoupons.push({ code, reason: "min_spend_not_met" });
        continue;
      }

      if (new Date(def.expiresAt).getTime() < Date.now()) {
        rejectedCoupons.push({ code, reason: "expired" });
        continue;
      }

      if (def.type === "percent") {
        const eligibleTotal = itemTotalForCouponEligibility(normalizedItems, def.eligibleCategories);
        const amount = round2((eligibleTotal * def.value) / 100);
        couponDiscountTotal += amount;
        appliedCoupons.push({ code, type: def.type, amount });
        continue;
      }

      if (def.type === "amount") {
        const amount = round2(def.value);
        couponDiscountTotal += amount;
        appliedCoupons.push({ code, type: def.type, amount });
        continue;
      }

      if (def.type === "shipping") {
        if (fulfillmentMethod === "ship_to_home") {
          const amount = shippingDiscounted;
          shippingDiscounted = 0;
          appliedCoupons.push({ code, type: def.type, amount });
        } else {
          rejectedCoupons.push({ code, reason: "not_applicable" });
        }
      }
    }

    const couponsBreakdown = appliedCoupons.map((c) => ({
      code: c.code,
      amount: c.amount,
      type: c.type as "percent" | "amount" | "shipping"
    }));

    const pointsRequested = Math.max(0, Math.floor(Number(input.redeemPoints ?? 0)));
    const pointsAvailable = customer.loyalty.pointsBalance;
    const pointsToUse = Math.min(pointsAvailable, pointsRequested);

    const maxPointsValue = round2((subtotal * promotions.points.maxRedemptionPercentOfSubtotal) / 100);
    const pointsValue = round2(pointsToUse * promotions.points.valuePerPoint);
    const pointsAmount = Math.min(pointsValue, maxPointsValue);
    const pointsFinal = pointsAmount === pointsValue ? pointsToUse : Math.floor(pointsAmount / promotions.points.valuePerPoint);

    const preTax = round2(subtotal - tierDiscountAmount - couponDiscountTotal - pointsAmount + shippingDiscounted);
    const tax = round2(Math.max(0, preTax * 0.08));
    const total = round2(preTax + tax);

    const breakdown: MoneyBreakdown = {
      currency: promotions.currency,
      subtotal,
      tierDiscount: { percent: tierPercent, amount: tierDiscountAmount },
      couponDiscounts: couponsBreakdown,
      pointsRedemption: { points: pointsFinal, amount: round2(pointsFinal * promotions.points.valuePerPoint) },
      shipping: { base: fulfillmentMethod === "ship_to_home" ? 5.99 : 0, discounted: shippingDiscounted },
      tax,
      total
    };

    return {
      customerId: customer.id,
      appliedTier: customer.loyalty.tier,
      breakdown,
      appliedCoupons,
      rejectedCoupons
    };
  });

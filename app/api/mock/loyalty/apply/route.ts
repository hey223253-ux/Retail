import { NextResponse, type NextRequest } from "next/server";
import { applyLoyalty } from "@/lib/services/loyaltyPromotionsService";
import { getSimulationOptions, jsonError, jsonOk, readJsonBody } from "@/app/api/mock/_utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody<{
      customerId: string;
      items: Array<{ sku: string; qty: number; unitPrice?: number }>;
      couponCodes?: string[];
      redeemPoints?: number;
      fulfillmentMethod?: "ship_to_home" | "click_and_collect";
      _simulate?: unknown;
    }>(request);

    const sim = getSimulationOptions(request, body);

    const result = await applyLoyalty(
      {
        customerId: body.customerId,
        items: body.items,
        couponCodes: body.couponCodes,
        redeemPoints: body.redeemPoints,
        fulfillmentMethod: body.fulfillmentMethod
      },
      sim
    );

    return jsonOk(result);
  } catch (e) {
    return jsonError(e);
  }
}

export const OPTIONS = () => NextResponse.json({}, { status: 204 });

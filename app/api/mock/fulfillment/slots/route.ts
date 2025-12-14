import { NextResponse, type NextRequest } from "next/server";
import { listFulfillmentSlots } from "@/lib/services/fulfillmentService";
import type { FulfillmentMethod } from "@/lib/services/types";
import { getSimulationOptions, jsonError, jsonOk } from "@/app/api/mock/_utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const methodParam = url.searchParams.get("method");
    const method: FulfillmentMethod | undefined =
      methodParam === "ship_to_home" || methodParam === "click_and_collect" ? methodParam : undefined;
    const locationId = url.searchParams.get("locationId") ?? undefined;

    const slots = await listFulfillmentSlots({ method, locationId }, getSimulationOptions(request));
    return jsonOk({ slots }, { count: slots.length });
  } catch (e) {
    return jsonError(e);
  }
}

export const OPTIONS = () => NextResponse.json({}, { status: 204 });

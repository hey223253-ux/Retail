import { NextResponse, type NextRequest } from "next/server";
import { getInventory } from "@/lib/services/inventoryService";
import { MockServiceError } from "@/lib/services/mockError";
import { getSimulationOptions, jsonError, jsonOk } from "@/app/api/mock/_utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const sku = url.searchParams.get("sku");
    const locationId = url.searchParams.get("locationId") ?? undefined;

    if (!sku) {
      throw new MockServiceError({
        code: "SKU_REQUIRED",
        status: 400,
        message: "sku query param is required"
      });
    }

    const data = await getInventory({ sku, locationId }, getSimulationOptions(request));
    return jsonOk(data, { locationCount: data.byLocation.length });
  } catch (e) {
    return jsonError(e);
  }
}

export const OPTIONS = () => NextResponse.json({}, { status: 204 });

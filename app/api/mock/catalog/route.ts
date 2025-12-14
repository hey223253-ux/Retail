import { NextResponse, type NextRequest } from "next/server";
import { listProducts } from "@/lib/services/catalogService";
import { getSimulationOptions, jsonError, jsonOk } from "@/app/api/mock/_utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const sku = url.searchParams.get("sku") ?? undefined;
    const category = url.searchParams.get("category") ?? undefined;
    const q = url.searchParams.get("q") ?? undefined;
    const limit = url.searchParams.get("limit");

    const data = await listProducts(
      {
        sku,
        category,
        q,
        limit: limit ? Number(limit) : undefined
      },
      getSimulationOptions(request)
    );

    return jsonOk({ products: data }, { count: data.length });
  } catch (e) {
    return jsonError(e);
  }
}

export const OPTIONS = () => NextResponse.json({}, { status: 204 });

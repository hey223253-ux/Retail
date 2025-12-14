import { NextResponse, type NextRequest } from "next/server";
import { getRecommendations } from "@/lib/services/recommendationService";
import { getSimulationOptions, jsonError, jsonOk } from "@/app/api/mock/_utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const customerId = url.searchParams.get("customerId") ?? undefined;
    const seedSku = url.searchParams.get("seedSku") ?? undefined;
    const limit = url.searchParams.get("limit");

    const data = await getRecommendations(
      { customerId, seedSku, limit: limit ? Number(limit) : undefined },
      getSimulationOptions(request)
    );

    return jsonOk(data, { count: data.recommendations.length });
  } catch (e) {
    return jsonError(e);
  }
}

export const OPTIONS = () => NextResponse.json({}, { status: 204 });

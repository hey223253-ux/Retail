import { NextResponse, type NextRequest } from "next/server";
import { checkout, type PosCheckoutInput } from "@/lib/services/posService";
import { getSimulationOptions, jsonError, jsonOk, readJsonBody } from "@/app/api/mock/_utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody<PosCheckoutInput & { _simulate?: unknown }>(request);
    const sim = getSimulationOptions(request, body);

    const result = await checkout(body, sim);
    return jsonOk(result);
  } catch (e) {
    return jsonError(e);
  }
}

export const OPTIONS = () => NextResponse.json({}, { status: 204 });

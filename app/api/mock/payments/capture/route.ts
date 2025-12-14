import { NextResponse, type NextRequest } from "next/server";
import { capturePayment } from "@/lib/services/paymentGatewayStub";
import { getSimulationOptions, jsonError, jsonOk, readJsonBody } from "@/app/api/mock/_utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody<{ authorizationId: string; amount?: number; _simulate?: unknown }>(request);
    const sim = getSimulationOptions(request, body);

    const capture = await capturePayment(
      {
        authorizationId: body.authorizationId,
        amount: body.amount
      },
      sim
    );

    return jsonOk({ capture }, { captureId: capture.captureId });
  } catch (e) {
    return jsonError(e);
  }
}

export const OPTIONS = () => NextResponse.json({}, { status: 204 });

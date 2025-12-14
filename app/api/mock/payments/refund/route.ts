import { NextResponse, type NextRequest } from "next/server";
import { refundPayment } from "@/lib/services/paymentGatewayStub";
import { getSimulationOptions, jsonError, jsonOk, readJsonBody } from "@/app/api/mock/_utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody<{ captureId: string; amount?: number; _simulate?: unknown }>(request);
    const sim = getSimulationOptions(request, body);

    const refund = await refundPayment(
      {
        captureId: body.captureId,
        amount: body.amount
      },
      sim
    );

    return jsonOk({ refund }, { refundId: refund.refundId });
  } catch (e) {
    return jsonError(e);
  }
}

export const OPTIONS = () => NextResponse.json({}, { status: 204 });

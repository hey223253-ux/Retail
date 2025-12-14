import { NextResponse, type NextRequest } from "next/server";
import { reserveFulfillmentSlot } from "@/lib/services/fulfillmentService";
import { getSimulationOptions, jsonError, jsonOk, readJsonBody } from "@/app/api/mock/_utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody<{ slotId: string; orderId?: string; reservationId?: string; _simulate?: unknown }>(request);
    const sim = getSimulationOptions(request, body);

    const reservation = await reserveFulfillmentSlot(
      {
        slotId: body.slotId,
        orderId: body.orderId,
        reservationId: body.reservationId
      },
      sim
    );

    return jsonOk({ reservation }, { reservationId: reservation.reservationId });
  } catch (e) {
    return jsonError(e);
  }
}

export const OPTIONS = () => NextResponse.json({}, { status: 204 });

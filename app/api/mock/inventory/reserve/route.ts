import { NextResponse, type NextRequest } from "next/server";
import { reserveInventory } from "@/lib/services/inventoryService";
import { getSimulationOptions, jsonError, jsonOk, readJsonBody } from "@/app/api/mock/_utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody<{
      sku: string;
      locationId: string;
      qty: number;
      reservationId?: string;
      _simulate?: unknown;
    }>(request);

    const sim = getSimulationOptions(request, body);

    const reservation = await reserveInventory(
      {
        sku: body.sku,
        locationId: body.locationId,
        qty: body.qty,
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

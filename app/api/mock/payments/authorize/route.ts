import { NextResponse, type NextRequest } from "next/server";
import { authorizePayment } from "@/lib/services/paymentGatewayStub";
import { getSimulationOptions, jsonError, jsonOk, readJsonBody } from "@/app/api/mock/_utils";
import type { PaymentMethodInput } from "@/lib/services/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody<{
      amount: number;
      currency?: "USD";
      method: PaymentMethodInput;
      simulate?: {
        forceFailureCode?: "insufficient_funds" | "do_not_honor" | "upi_timeout" | "gift_card_insufficient_balance";
        upiPending?: boolean;
      };
      _simulate?: unknown;
    }>(request);

    const sim = getSimulationOptions(request, body);

    const authorization = await authorizePayment(
      {
        amount: body.amount,
        currency: body.currency,
        method: body.method,
        simulate: body.simulate
      },
      sim
    );

    return jsonOk({ authorization }, { authorizationId: authorization.authorizationId });
  } catch (e) {
    return jsonError(e);
  }
}

export const OPTIONS = () => NextResponse.json({}, { status: 204 });

import { NextResponse } from "next/server";

import { normalizeOpsError } from "../../../lib/ops/errors";
import { runFulfillmentAgent } from "../../../lib/ops/fulfillmentAgent";
import type { FulfillmentAgentRequest } from "../../../lib/ops/types";

export async function POST(req: Request): Promise<Response> {
  try {
    const body: unknown = await req.json();
    const result = runFulfillmentAgent(body as FulfillmentAgentRequest);
    return NextResponse.json(result);
  } catch (err) {
    const e = normalizeOpsError(err);
    return NextResponse.json(
      {
        error: {
          code: e.code,
          message: e.safeMessage,
          details: e.details,
        },
      },
      { status: e.httpStatus },
    );
  }
}

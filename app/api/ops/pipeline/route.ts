import { NextResponse } from "next/server";

import { normalizeOpsError } from "../../../lib/ops/errors";
import { runOpsPipelineSafe } from "../../../lib/ops/pipeline";
import type { OpsPipelineRequest } from "../../../lib/ops/types";

export async function POST(req: Request): Promise<Response> {
  try {
    const body: unknown = await req.json();
    const result = runOpsPipelineSafe(body as OpsPipelineRequest);

    if (result.ok) {
      return NextResponse.json(result.data);
    }

    return NextResponse.json(
      {
        error: {
          stage: result.stage,
          code: result.error.code,
          message: result.error.safeMessage,
          details: result.error.details,
        },
        partial: result.partial,
      },
      { status: 409 },
    );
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

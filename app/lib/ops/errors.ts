export type OpsErrorCode =
  | "BAD_REQUEST"
  | "OUT_OF_STOCK"
  | "PAYMENT_DECLINED"
  | "PAYMENT_RETRY_EXHAUSTED"
  | "PAYMENT_METHOD_UNAVAILABLE"
  | "SLOT_UNAVAILABLE"
  | "FULFILLMENT_FAILED"
  | "INTERNAL";

export class OpsError extends Error {
  public readonly code: OpsErrorCode;
  public readonly httpStatus: number;
  public readonly safeMessage: string;
  public readonly details?: Record<string, unknown>;

  public constructor(params: {
    code: OpsErrorCode;
    message: string;
    safeMessage: string;
    httpStatus?: number;
    details?: Record<string, unknown>;
  }) {
    super(params.message);
    this.name = "OpsError";
    this.code = params.code;
    this.httpStatus = params.httpStatus ?? 500;
    this.safeMessage = params.safeMessage;
    this.details = params.details;
  }
}

export function normalizeOpsError(err: unknown): OpsError {
  if (err instanceof OpsError) return err;

  if (err instanceof Error) {
    return new OpsError({
      code: "INTERNAL",
      message: err.message,
      safeMessage: "Something went wrong while processing the request. Please try again.",
      httpStatus: 500,
    });
  }

  return new OpsError({
    code: "INTERNAL",
    message: "Unknown error",
    safeMessage: "Something went wrong while processing the request. Please try again.",
    httpStatus: 500,
  });
}

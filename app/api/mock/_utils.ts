import { NextResponse, type NextRequest } from "next/server";
import { MockServiceError } from "@/lib/services/mockError";
import type { SimulationOptions } from "@/lib/services/types";

const maybeNumber = (value: string | null) => {
  if (value === null) return undefined;
  if (value.trim() === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
};

type BodySimulation = {
  latencyMs?: number;
  errorRate?: number;
  forceErrorCode?: string;
};

const extractBodySimulation = (body: unknown): BodySimulation | undefined => {
  if (!body || typeof body !== "object") return undefined;
  const sim = (body as Record<string, unknown>)._simulate;
  if (!sim || typeof sim !== "object") return undefined;

  const simObj = sim as Record<string, unknown>;
  return {
    latencyMs: typeof simObj.latencyMs === "number" ? simObj.latencyMs : undefined,
    errorRate: typeof simObj.errorRate === "number" ? simObj.errorRate : undefined,
    forceErrorCode: typeof simObj.forceErrorCode === "string" ? simObj.forceErrorCode : undefined
  };
};

export const getSimulationOptions = (request: NextRequest, body?: unknown): SimulationOptions => {
  const url = new URL(request.url);

  const latencyMs =
    maybeNumber(url.searchParams.get("latencyMs")) ?? maybeNumber(request.headers.get("x-mock-latency-ms"));
  const errorRate =
    maybeNumber(url.searchParams.get("errorRate")) ?? maybeNumber(request.headers.get("x-mock-error-rate"));
  const forceErrorCode = url.searchParams.get("forceError") ?? undefined;

  const bodySim = extractBodySimulation(body);

  return {
    latencyMs: bodySim?.latencyMs ?? latencyMs,
    errorRate: bodySim?.errorRate ?? errorRate,
    forceErrorCode: bodySim?.forceErrorCode ?? forceErrorCode
  };
};

export const jsonOk = (data: unknown, meta?: Record<string, unknown>, status = 200) =>
  NextResponse.json(
    {
      data,
      meta: {
        generatedAt: new Date().toISOString(),
        ...meta
      }
    },
    { status }
  );

export const jsonError = (error: unknown) => {
  if (error instanceof MockServiceError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          retryable: error.retryable ?? false,
          details: error.details ?? null
        }
      },
      { status: error.status }
    );
  }

  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Unexpected mock service error",
        retryable: false
      }
    },
    { status: 500 }
  );
};

export const readJsonBody = async <T = unknown>(request: NextRequest): Promise<T> => {
  try {
    return (await request.json()) as T;
  } catch {
    throw new MockServiceError({ code: "INVALID_JSON", status: 400, message: "Request body must be valid JSON" });
  }
};

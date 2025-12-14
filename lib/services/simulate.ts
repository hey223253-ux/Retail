import { MockServiceError } from "@/lib/services/mockError";
import type { SimulationOptions } from "@/lib/services/types";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const maybeNumber = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return undefined;
};

export const normalizeSimulationOptions = (options?: SimulationOptions): Required<SimulationOptions> => {
  const latencyMs = maybeNumber(options?.latencyMs) ?? 0;
  const errorRate = Math.min(1, Math.max(0, maybeNumber(options?.errorRate) ?? 0));
  const forceErrorCode = (options?.forceErrorCode ?? "").toString();
  return {
    latencyMs,
    errorRate,
    forceErrorCode: forceErrorCode.length > 0 ? forceErrorCode : ""
  };
};

export const withSimulation = async <T>(
  options: SimulationOptions | undefined,
  fn: () => Promise<T>
): Promise<T> => {
  const sim = normalizeSimulationOptions(options);

  if (sim.latencyMs > 0) await sleep(sim.latencyMs);

  if (sim.forceErrorCode) {
    throw new MockServiceError({
      code: sim.forceErrorCode,
      status: 400,
      message: `Forced error: ${sim.forceErrorCode}`
    });
  }

  if (sim.errorRate > 0 && Math.random() < sim.errorRate) {
    throw new MockServiceError({
      code: "MOCK_RANDOM_FAILURE",
      status: 503,
      message: "Synthetic backend error (randomized)",
      retryable: true
    });
  }

  return fn();
};

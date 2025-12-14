import { MockServiceError } from "@/lib/services/mockError";
import { withSimulation } from "@/lib/services/simulate";
import { adjustGiftCardBalance, getGiftCardBalance, paymentFixtures } from "@/lib/services/paymentFixtures";
import type {
  CurrencyCode,
  PaymentAuthorization,
  PaymentCapture,
  PaymentMethodInput,
  PaymentRefund,
  SimulationOptions
} from "@/lib/services/types";

const makeId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

type StoredAuthorization = PaymentAuthorization & {
  capturedAmount?: number;
};

const authorizations = new Map<string, StoredAuthorization>();
const captures = new Map<string, PaymentCapture & { method: PaymentMethodInput }>();
const refunds = new Map<string, PaymentRefund>();

export type AuthorizePaymentInput = {
  amount: number;
  currency?: CurrencyCode;
  method: PaymentMethodInput;
  idempotencyKey?: string;
  simulate?: {
    forceFailureCode?: "insufficient_funds" | "do_not_honor" | "upi_timeout" | "gift_card_insufficient_balance";
    upiPending?: boolean;
  };
};

export const authorizePayment = async (
  input: AuthorizePaymentInput,
  options?: SimulationOptions
): Promise<PaymentAuthorization> =>
  withSimulation(options, async () => {
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new MockServiceError({ code: "INVALID_AMOUNT", status: 400, message: "amount must be a positive number" });
    }

    const currency = input.currency ?? "USD";

    const now = new Date().toISOString();
    const authorizationId = makeId("auth");

    const decline = (failureCode: string, retryable: boolean, message: string) => {
      throw new MockServiceError({
        code: "PAYMENT_DECLINED",
        status: 402,
        message,
        retryable,
        details: { failureCode, retryable }
      });
    };

    const forced = input.simulate?.forceFailureCode;
    if (forced) {
      if (forced === "upi_timeout") return decline(forced, true, "UPI collect request timed out");
      if (forced === "gift_card_insufficient_balance") return decline(forced, false, "Gift card has insufficient balance");
      if (forced === "insufficient_funds") return decline(forced, false, "Card declined (insufficient funds)");
      if (forced === "do_not_honor") return decline(forced, false, "Card declined (do not honor)");
    }

    if (input.method.type === "card") {
      const last4 = input.method.cardNumber.slice(-4);
      if (input.method.cardNumber.endsWith("0002")) return decline("insufficient_funds", false, "Card declined (insufficient funds)");
      if (input.method.cardNumber.endsWith("0003")) return decline("do_not_honor", false, "Card declined (do not honor)");

      const auth: StoredAuthorization = {
        authorizationId,
        status: "authorized",
        amount: Math.round(amount * 100) / 100,
        currency,
        method: { ...input.method, cardNumber: `**** **** **** ${last4}` },
        createdAt: now
      };
      authorizations.set(authorizationId, auth);
      return auth;
    }

    if (input.method.type === "upi") {
      if (input.method.vpa.toLowerCase().includes("timeout")) {
        return decline("upi_timeout", true, "UPI collect request timed out");
      }

      const status: PaymentAuthorization["status"] = input.simulate?.upiPending ? "pending" : "authorized";
      const auth: StoredAuthorization = {
        authorizationId,
        status,
        amount: Math.round(amount * 100) / 100,
        currency,
        method: input.method,
        createdAt: now
      };
      authorizations.set(authorizationId, auth);
      return auth;
    }

    if (input.method.type === "gift_card") {
      const balance = getGiftCardBalance(input.method.giftCardNumber);
      const fixture = paymentFixtures.giftCards.find((g) => g.giftCardNumber === input.method.giftCardNumber);
      if (!fixture || balance === undefined) {
        throw new MockServiceError({
          code: "GIFT_CARD_NOT_FOUND",
          status: 404,
          message: "Unknown gift card",
          details: { giftCardNumber: input.method.giftCardNumber }
        });
      }

      if (input.method.pin && input.method.pin !== fixture.pin) {
        throw new MockServiceError({ code: "GIFT_CARD_PIN_INVALID", status: 401, message: "Invalid gift card PIN" });
      }

      if (balance < amount) return decline("gift_card_insufficient_balance", false, "Gift card has insufficient balance");

      const auth: StoredAuthorization = {
        authorizationId,
        status: "authorized",
        amount: Math.round(amount * 100) / 100,
        currency,
        method: input.method,
        createdAt: now
      };
      authorizations.set(authorizationId, auth);
      return auth;
    }

    if (input.method.type === "cash") {
      const auth: StoredAuthorization = {
        authorizationId,
        status: "authorized",
        amount: Math.round(amount * 100) / 100,
        currency,
        method: input.method,
        createdAt: now
      };
      authorizations.set(authorizationId, auth);
      return auth;
    }

    throw new MockServiceError({ code: "PAYMENT_METHOD_UNSUPPORTED", status: 400, message: "Unsupported payment method" });
  });

export const capturePayment = async (
  input: { authorizationId: string; amount?: number },
  options?: SimulationOptions
): Promise<PaymentCapture> =>
  withSimulation(options, async () => {
    const auth = authorizations.get(input.authorizationId);
    if (!auth) {
      throw new MockServiceError({
        code: "AUTHORIZATION_NOT_FOUND",
        status: 404,
        message: "Unknown authorizationId"
      });
    }

    if (auth.status === "pending") {
      throw new MockServiceError({
        code: "AUTH_NOT_READY",
        status: 409,
        message: "Authorization is pending confirmation"
      });
    }

    const amount = Math.round(Number(input.amount ?? auth.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new MockServiceError({ code: "INVALID_AMOUNT", status: 400, message: "amount must be a positive number" });
    }

    if (amount > auth.amount) {
      throw new MockServiceError({
        code: "CAPTURE_AMOUNT_EXCEEDS_AUTH",
        status: 400,
        message: "capture amount exceeds authorized amount"
      });
    }

    const captureId = makeId("cap");

    if (auth.method.type === "gift_card") {
      adjustGiftCardBalance(auth.method.giftCardNumber, -amount);
    }

    const capture: PaymentCapture = {
      captureId,
      authorizationId: auth.authorizationId,
      status: "captured",
      amount,
      currency: auth.currency,
      createdAt: new Date().toISOString()
    };

    captures.set(captureId, { ...capture, method: auth.method });
    auth.capturedAmount = (auth.capturedAmount ?? 0) + amount;
    authorizations.set(auth.authorizationId, auth);

    return capture;
  });

export const refundPayment = async (
  input: { captureId: string; amount?: number },
  options?: SimulationOptions
): Promise<PaymentRefund> =>
  withSimulation(options, async () => {
    const capture = captures.get(input.captureId);
    if (!capture) {
      throw new MockServiceError({
        code: "CAPTURE_NOT_FOUND",
        status: 404,
        message: "Unknown captureId"
      });
    }

    const amount = Math.round(Number(input.amount ?? capture.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new MockServiceError({ code: "INVALID_AMOUNT", status: 400, message: "amount must be a positive number" });
    }

    if (amount > capture.amount) {
      throw new MockServiceError({
        code: "REFUND_AMOUNT_EXCEEDS_CAPTURE",
        status: 400,
        message: "refund amount exceeds capture amount"
      });
    }

    if (capture.method.type === "gift_card") {
      adjustGiftCardBalance(capture.method.giftCardNumber, amount);
    }

    const refundId = makeId("rfnd");
    const refund: PaymentRefund = {
      refundId,
      captureId: capture.captureId,
      status: "refunded",
      amount,
      currency: capture.currency,
      createdAt: new Date().toISOString()
    };

    refunds.set(refundId, refund);
    return refund;
  });

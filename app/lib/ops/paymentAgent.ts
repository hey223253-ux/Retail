import { OpsError } from "./errors";
import { chargeSavedCard, chargeUpi, collectPosPayment, redeemGiftCard } from "./paymentMock";
import type { PaymentAgentRequest, PaymentAgentResponse, PaymentAttempt, PaymentMethod } from "./types";

function orderMethods(methods: PaymentMethod[]): PaymentMethod[] {
  const gift: PaymentMethod[] = [];
  const rest: PaymentMethod[] = [];

  for (const m of methods) {
    if (m.type === "GIFT_CARD") gift.push(m);
    else rest.push(m);
  }

  return [...gift, ...rest];
}

export function runPaymentAgent(request: PaymentAgentRequest): PaymentAgentResponse {
  if (!request.orderId) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: "orderId is required",
      safeMessage: "Please confirm the order reference before we take payment.",
      httpStatus: 400,
    });
  }

  if (!Number.isFinite(request.amount) || request.amount <= 0) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: "amount must be > 0",
      safeMessage: "Please confirm the order total so we can take payment.",
      httpStatus: 400,
    });
  }

  if (!request.currency) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: "currency is required",
      safeMessage: "Please confirm the currency so we can take payment.",
      httpStatus: 400,
    });
  }

  if (!Array.isArray(request.methods) || request.methods.length === 0) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: "methods are required",
      safeMessage: "Please choose a payment method (card, UPI, gift card, or pay in-store).",
      httpStatus: 400,
    });
  }

  const maxRetries = request.maxRetriesPerMethod ?? 2;
  const methods = orderMethods(request.methods);

  let remainingAmount = request.amount;
  let paidAmount = 0;
  const attempts: PaymentAttempt[] = [];

  const failureTemplates = {
    customerMessage:
      "I couldn’t complete the payment. You can retry, use a different method, or choose in-store payment.",
    retryAdvice: "Please retry once or pick a different payment method.",
  };

  for (const method of methods) {
    if (remainingAmount <= 0) break;

    if (method.type === "GIFT_CARD") {
      const res = redeemGiftCard({
        orderId: request.orderId,
        giftCardNumber: method.giftCardNumber,
        pin: method.pin,
        amount: remainingAmount,
        currency: request.currency,
      });

      attempts.push({
        method,
        amount: remainingAmount,
        status: res.status,
        referenceId: res.referenceId,
        failureCode: res.failureCode,
      });

      if (res.status === "SUCCESS") {
        paidAmount += res.appliedAmount;
        remainingAmount -= res.appliedAmount;
      }

      continue;
    }

    if (method.type === "POS") {
      const res = collectPosPayment({
        orderId: request.orderId,
        storeId: method.storeId,
        amount: remainingAmount,
        currency: request.currency,
      });

      attempts.push({
        method,
        amount: remainingAmount,
        status: res.status,
        referenceId: res.referenceId,
        failureCode: res.failureCode,
      });

      return {
        orderId: request.orderId,
        status: "PENDING",
        paidAmount,
        remainingAmount,
        attempts,
        salesInstructions: {
          customerMessage:
            "Your order is reserved. Please complete payment at the store POS within the pickup window to confirm the order.",
          suggestedNextActions: [
            `Ask the customer to pay at store ${method.storeId} using the reference ${res.referenceId}.`,
            "Once POS payment is confirmed, proceed to fulfillment scheduling.",
          ],
        },
      };
    }

    const chargeOnce = (): { status: "SUCCESS" | "DECLINED"; referenceId: string; failureCode?: string } => {
      if (method.type === "SAVED_CARD") {
        const res = chargeSavedCard({
          orderId: request.orderId,
          savedCardId: method.savedCardId,
          amount: remainingAmount,
          currency: request.currency,
        });

        return res;
      }

      const res = chargeUpi({
        orderId: request.orderId,
        upiId: method.upiId,
        amount: remainingAmount,
        currency: request.currency,
      });

      return res;
    };

    let attemptNo = 0;
    let lastFailure: { referenceId: string; failureCode?: string } | undefined;

    while (attemptNo < maxRetries && remainingAmount > 0) {
      attemptNo += 1;
      const res = chargeOnce();

      attempts.push({
        method,
        amount: remainingAmount,
        status: res.status,
        referenceId: res.referenceId,
        failureCode: res.failureCode,
      });

      if (res.status === "SUCCESS") {
        paidAmount += remainingAmount;
        remainingAmount = 0;
        break;
      }

      lastFailure = { referenceId: res.referenceId, failureCode: res.failureCode };
    }

    if (remainingAmount === 0) break;

    if (lastFailure) {
      // Continue to the next method if one exists; otherwise fail.
      continue;
    }
  }

  if (remainingAmount === 0) {
    return {
      orderId: request.orderId,
      status: "SUCCESS",
      paidAmount,
      remainingAmount,
      attempts,
      salesInstructions: {
        customerMessage: "Payment confirmed. I’ll now schedule your delivery or pickup.",
        suggestedNextActions: ["Proceed to fulfillment scheduling."],
      },
    };
  }

  const lastAttempt = attempts.at(-1);

  return {
    orderId: request.orderId,
    status: "FAILED",
    paidAmount,
    remainingAmount,
    attempts,
    failure: {
      code: lastAttempt?.failureCode ?? "PAYMENT_FAILED",
      safeMessage: failureTemplates.customerMessage,
      retryAdvice: failureTemplates.retryAdvice,
    },
    salesInstructions: {
      customerMessage: failureTemplates.customerMessage,
      suggestedNextActions: [
        "Offer the customer a different payment method (UPI, a different saved card, or gift card).",
        "If the customer is nearby, offer in-store POS payment.",
      ],
    },
  };
}

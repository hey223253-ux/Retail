import { OpsError } from "./errors";

type PaymentResult = {
  status: "SUCCESS" | "DECLINED" | "PENDING";
  referenceId: string;
  failureCode?: string;
};

type GiftCardResult = PaymentResult & { appliedAmount: number };

type CardChargeParams = {
  orderId: string;
  savedCardId: string;
  amount: number;
  currency: string;
};

type UpiChargeParams = {
  orderId: string;
  upiId: string;
  amount: number;
  currency: string;
};

type GiftCardRedeemParams = {
  orderId: string;
  giftCardNumber: string;
  pin: string;
  amount: number;
  currency: string;
};

type PosCollectParams = {
  orderId: string;
  storeId: string;
  amount: number;
  currency: string;
};

const attemptCounter = new Map<string, number>();
const giftCardBalances = new Map<string, number>();
let refCounter = 0;

function nextRef(prefix: string): string {
  return `${prefix}_${++refCounter}`;
}

export function resetPaymentMock(): void {
  attemptCounter.clear();
  giftCardBalances.clear();
  refCounter = 0;

  giftCardBalances.set("GC-50", 50);
  giftCardBalances.set("GC-25", 25);
  giftCardBalances.set("GC-100", 100);
}

function bumpAttempt(key: string): number {
  const next = (attemptCounter.get(key) ?? 0) + 1;
  attemptCounter.set(key, next);
  return next;
}

export function redeemGiftCard(params: GiftCardRedeemParams): GiftCardResult {
  if (params.pin !== "1234") {
    return {
      status: "DECLINED",
      referenceId: nextRef("gc"),
      failureCode: "GIFT_CARD_INVALID_PIN",
      appliedAmount: 0,
    };
  }

  const currentBalance = giftCardBalances.get(params.giftCardNumber) ?? 0;
  if (currentBalance <= 0) {
    return {
      status: "DECLINED",
      referenceId: nextRef("gc"),
      failureCode: "GIFT_CARD_EMPTY",
      appliedAmount: 0,
    };
  }

  const appliedAmount = Math.min(currentBalance, params.amount);
  giftCardBalances.set(params.giftCardNumber, currentBalance - appliedAmount);

  return {
    status: "SUCCESS",
    referenceId: nextRef("gc"),
    appliedAmount,
  };
}

export function chargeSavedCard(params: CardChargeParams): {
  status: "SUCCESS" | "DECLINED";
  referenceId: string;
  failureCode?: string;
} {
  if (params.amount <= 0) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: "Card amount must be > 0",
      safeMessage: "Please confirm the payment amount.",
      httpStatus: 400,
    });
  }

  const attempt = bumpAttempt(`card:${params.savedCardId}`);

  if (params.savedCardId.includes("decline")) {
    return {
      status: "DECLINED",
      referenceId: nextRef("card"),
      failureCode: "CARD_DECLINED",
    };
  }

  if (params.savedCardId.includes("flaky") && attempt === 1) {
    return {
      status: "DECLINED",
      referenceId: nextRef("card"),
      failureCode: "CARD_TEMPORARY_FAILURE",
    };
  }

  return {
    status: "SUCCESS",
    referenceId: nextRef("card"),
  };
}

export function chargeUpi(params: UpiChargeParams): {
  status: "SUCCESS" | "DECLINED";
  referenceId: string;
  failureCode?: string;
} {
  const attempt = bumpAttempt(`upi:${params.upiId}`);

  if (params.upiId.includes("fail")) {
    return {
      status: "DECLINED",
      referenceId: nextRef("upi"),
      failureCode: "UPI_DECLINED",
    };
  }

  if (params.upiId.includes("flaky") && attempt === 1) {
    return {
      status: "DECLINED",
      referenceId: nextRef("upi"),
      failureCode: "UPI_TIMEOUT",
    };
  }

  return {
    status: "SUCCESS",
    referenceId: nextRef("upi"),
  };
}

export function collectPosPayment(params: PosCollectParams): PaymentResult {
  if (!params.storeId) {
    throw new OpsError({
      code: "BAD_REQUEST",
      message: "storeId is required for POS",
      safeMessage: "Please confirm which store you’ll pay at.",
      httpStatus: 400,
    });
  }

  return {
    status: "PENDING",
    referenceId: nextRef("pos"),
  };
}

resetPaymentMock();

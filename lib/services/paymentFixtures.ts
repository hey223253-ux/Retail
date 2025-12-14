import fixturesRaw from "@/data/mock/payment_fixtures.json";

export type GiftCardFixture = {
  giftCardNumber: string;
  pin: string;
  currency: "USD";
  balance: number;
};

export const paymentFixtures = fixturesRaw as {
  testCards: Array<Record<string, unknown>>;
  giftCards: GiftCardFixture[];
  upi: Array<Record<string, unknown>>;
};

const giftCardBalances = new Map<string, number>(paymentFixtures.giftCards.map((g) => [g.giftCardNumber, g.balance]));

export const getGiftCardBalance = (giftCardNumber: string) => giftCardBalances.get(giftCardNumber);

export const adjustGiftCardBalance = (giftCardNumber: string, delta: number) => {
  const current = giftCardBalances.get(giftCardNumber) ?? 0;
  giftCardBalances.set(giftCardNumber, current + delta);
};

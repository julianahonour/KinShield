export type ContactReviewSnapshot = {
  vault: {
    address: string; version: string; active: boolean; contact: string; knownRecipient: string;
    paymentLimit: string; dailyLimit: string; cooldownSeconds: number; verifier: string | null; usdLimit: string | null;
  };
  payment: null | {
    address: string; id: string; amount: string; recipient: string; status: string; version: string;
    review: boolean; executeAfter: number; expires: number;
    market: null | { generation: string; initialPrice: string; anchor: string; latest: string; marketAt: number; issued: number; expires: number; evidence: string };
  };
};

/** Stable identity for the exact public state a contact reviewed before signing. */
export function contactReviewFingerprint(value: ContactReviewSnapshot) {
  return JSON.stringify(value);
}

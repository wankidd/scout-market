export type DataRoute = "key" | "x402" | "cassette";

export type PaymentEvidence = {
  network: string;
  tx: string;
  amountBase: string;
  payTo: string;
  payer: string;
};

export type EvidenceMeta = {
  route: DataRoute;
  method: "GET";
  path: string;
  query: Record<string, string>;
  status: number;
  bodySha256: string;
  fetchedAt: string;
  payment?: PaymentEvidence;
};

export type DataResponse = {
  status: number;
  body: unknown;
  evidence: EvidenceMeta;
};

export class CassetteMiss extends Error {
  constructor(public key: string) {
    super(`CassetteMiss: ${key}`);
    this.name = "CassetteMiss";
  }
}

export class PolicyViolation extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PolicyViolation";
  }
}

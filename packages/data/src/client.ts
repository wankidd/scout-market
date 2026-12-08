import { createHash } from "node:crypto";
import { sha256Hex } from "@scout/shared";
import { CassetteStore, cassetteKey } from "./cassette.js";
import { CreditMeter } from "./credit-meter.js";
import {
  parsePaymentRequiredHeader,
  selectSolanaRequirement,
  SpendBudget,
  type X402PolicyConfig,
} from "./x402-policy.js";
import {
  type DataResponse,
  type DataRoute,
  type EvidenceMeta,
  PolicyViolation,
} from "./types.js";

export type DataClientOptions = {
  route: DataRoute;
  cassette?: CassetteStore;
  record?: boolean;
  apiKey?: string;
  proBaseUrl?: string;
  x402BaseUrl?: string;
  fetchImpl?: typeof fetch;
  creditMeter?: CreditMeter;
  x402Policy?: X402PolicyConfig;
  spendBudget?: SpendBudget;
  /** Injected payer for live x402 (M4). Returns payment signature header. */
  x402Payer?: (reqs: ReturnType<typeof parsePaymentRequiredHeader>) => Promise<{
    paymentSignatureHeader: string;
    payment: NonNullable<EvidenceMeta["payment"]>;
  }>;
  labelReplay?: boolean;
};

function bodySha(body: unknown): string {
  return sha256Hex(typeof body === "string" ? body : JSON.stringify(body));
}

function queryString(query: Record<string, string>): string {
  const keys = Object.keys(query).sort();
  if (keys.length === 0) return "";
  return (
    "?" +
    keys
      .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(query[k]!)}`)
      .join("&")
  );
}

export class DataClient {
  private fetchImpl: typeof fetch;
  constructor(private opts: DataClientOptions) {
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  async get(path: string, query: Record<string, string> = {}): Promise<DataResponse> {
    const key = cassetteKey("GET", path, query);
    const route = this.opts.route;

    if (route === "cassette") {
      if (!this.opts.cassette) throw new Error("cassette store required");
      const entry = this.opts.cassette.get(key);
      const evidence: EvidenceMeta = {
        route: "cassette",
        method: "GET",
        path,
        query,
        status: entry.status,
        bodySha256: bodySha(entry.body),
        fetchedAt: entry.recordedAt,
        payment: entry.payment ?? undefined,
      };
      return { status: entry.status, body: entry.body, evidence };
    }

    this.opts.creditMeter?.assertAllowed();

    if (route === "key") {
      const base = this.opts.proBaseUrl ?? "https://pro-api.coingecko.com/api/v3";
      const url = `${base}${path}${queryString(query)}`;
      const res = await this.fetchImpl(url, {
        headers: {
          accept: "application/json",
          ...(this.opts.apiKey ? { "x-cg-pro-api-key": this.opts.apiKey } : {}),
        },
      });
      const body = await res.json().catch(() => null);
      this.opts.creditMeter?.record(path);
      const evidence: EvidenceMeta = {
        route: "key",
        method: "GET",
        path,
        query,
        status: res.status,
        bodySha256: bodySha(body),
        fetchedAt: new Date().toISOString(),
      };
      if (this.opts.record && this.opts.cassette) {
        this.opts.cassette.append({
          key,
          route: "key",
          recordedAt: evidence.fetchedAt,
          request: { path, query },
          status: res.status,
          body,
          payment: null,
        });
      }
      return { status: res.status, body, evidence };
    }

    // x402
    const base =
      this.opts.x402BaseUrl ?? "https://pro-api.coingecko.com/api/v3/x402";
    const url = `${base}${path}${queryString(query)}`;
    const unpaid = await this.fetchImpl(url, {
      headers: { accept: "application/json" },
    });

    if (unpaid.status !== 402) {
      const body = await unpaid.json().catch(() => null);
      const evidence: EvidenceMeta = {
        route: "x402",
        method: "GET",
        path,
        query,
        status: unpaid.status,
        bodySha256: bodySha(body),
        fetchedAt: new Date().toISOString(),
      };
      return { status: unpaid.status, body, evidence };
    }

    const paymentRequired =
      unpaid.headers.get("PAYMENT-REQUIRED") ??
      unpaid.headers.get("payment-required");
    if (!paymentRequired) {
      throw new PolicyViolation("402 without PAYMENT-REQUIRED header");
    }
    const reqs = parsePaymentRequiredHeader(paymentRequired);
    if (!this.opts.x402Policy || !this.opts.spendBudget) {
      throw new PolicyViolation("x402 policy/budget not configured");
    }
    selectSolanaRequirement(reqs, this.opts.x402Policy, this.opts.spendBudget);

    if (!this.opts.x402Payer) {
      throw new PolicyViolation("x402 payer not configured (set X402_ENABLED)");
    }

    const paid = await this.opts.x402Payer(reqs);
    const res = await this.fetchImpl(url, {
      headers: {
        accept: "application/json",
        "PAYMENT-SIGNATURE": paid.paymentSignatureHeader,
      },
    });
    const body = await res.json().catch(() => null);
    if (res.status === 200) {
      this.opts.spendBudget.record(Number(paid.payment.amountBase));
    }
    this.opts.creditMeter?.record(path);
    const evidence: EvidenceMeta = {
      route: "x402",
      method: "GET",
      path,
      query,
      status: res.status,
      bodySha256: bodySha(body),
      fetchedAt: new Date().toISOString(),
      payment: paid.payment,
    };
    if (this.opts.record && this.opts.cassette) {
      this.opts.cassette.append({
        key,
        route: "x402",
        recordedAt: evidence.fetchedAt,
        request: { path, query },
        status: res.status,
        body,
        payment: paid.payment,
      });
    }
    return { status: res.status, body, evidence };
  }
}

export function stableBodySha256(body: unknown): string {
  return createHash("sha256")
    .update(typeof body === "string" ? body : JSON.stringify(body))
    .digest("hex");
}

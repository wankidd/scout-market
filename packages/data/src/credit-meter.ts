export class CreditMeter {
  total = 0;
  byEndpoint = new Map<string, number>();
  paused = false;
  refused = false;

  constructor(public softCap: number) {}

  record(endpoint: string): void {
    this.total += 1;
    this.byEndpoint.set(endpoint, (this.byEndpoint.get(endpoint) ?? 0) + 1);
    if (this.total >= this.softCap) {
      this.refused = true;
      this.paused = true;
    } else if (this.total >= this.softCap * 0.8) {
      this.paused = true;
    }
    if (this.total % 100 === 0) {
      console.info(`[CreditMeter] ${this.total} calls (cap ${this.softCap})`);
    }
  }

  assertAllowed(): void {
    if (this.refused) {
      throw new Error(`CREDIT_SOFT_CAP reached (${this.softCap})`);
    }
  }
}

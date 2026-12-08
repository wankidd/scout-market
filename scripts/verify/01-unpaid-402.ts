/**
 * Spike V1/V5: unpaid x402 probe — expect 402 + PAYMENT-REQUIRED (or network error).
 */
async function main() {
  const url =
    process.env.CG_X402_BASE_URL ??
    "https://pro-api.coingecko.com/api/v3/x402/onchain/search/pools?network=solana&query=sol";

  try {
    const res = await fetch(url, { headers: { accept: "application/json" } });
    const paymentRequired =
      res.headers.get("PAYMENT-REQUIRED") ?? res.headers.get("payment-required");
    console.log(
      JSON.stringify(
        {
          status: res.status,
          hasPaymentRequired: Boolean(paymentRequired),
          decoded: paymentRequired
            ? JSON.parse(Buffer.from(paymentRequired, "base64").toString("utf8"))
            : null,
        },
        null,
        2,
      ),
    );
  } catch (err) {
    console.log(JSON.stringify({ error: String(err) }, null, 2));
  }
}

main();

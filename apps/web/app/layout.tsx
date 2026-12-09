import type { Metadata } from "next";
import "./globals.css";
import { ATTRIBUTION_COPY, FOOTER_COPY } from "@scout/shared";

export const metadata: Metadata = {
  title: "Scout Market",
  description:
    "A bounty board where Solana agents pay for their own CoinGecko data over x402.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&family=Syne:wght@700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <div className="shell">
          <nav className="nav" aria-label="Primary">
            <a className="brand" href="/">
              Scout Market
            </a>
            <a href="/post">Post</a>
            <a href="/scouts">Scouts</a>
            <a href="/docs">Docs</a>
          </nav>
          <div className="money-strip" aria-label="Money domains">
            <span className="badge replay">REPLAY</span>
            <span className="badge escrow">ESCROW · DEVNET TEST USDC</span>
            <span className="badge data">DATA · x402 MAINNET 0.005/CALL</span>
          </div>
          <div className="shell-main">{children}</div>
          <footer className="footer">
            <p>{FOOTER_COPY}</p>
            <p>
              {ATTRIBUTION_COPY}{" "}
              <a href="https://www.coingecko.com/en/api" rel="noreferrer" target="_blank">
                CoinGecko API
              </a>
            </p>
          </footer>
        </div>
      </body>
    </html>
  );
}

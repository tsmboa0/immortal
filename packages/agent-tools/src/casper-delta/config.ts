/** Casper Delta testnet contract addresses (Dec 2025 deployment). */
export const DELTA_TESTNET = {
  marketPackageHash:
    "412764be7266d8431b5381ca1cbf840dbb93640ccc1b5c0393e40eb3c4aae519",
  longTokenPackageHash:
    "226ef7940f010c57dcc2dd1e7d8c06e126472e28a11319aec8cd8d56bad162cb",
  shortTokenPackageHash:
    "48f1fe2756bd9d66b1102c58e87a9ca6b2e33990571d9904b71c39df72417d11",
  oraclePackageHash:
    "2879d6e927289197aab0101cc033f532fe22e4ab4686e44b5743cb1333031acc",
  /** Competition mode faucetable WCSPR (default on testnet UI). */
  wcsprPackageHash:
    "6c09a60d42b35329f20941bceb4bdb5b2104dd96ad2ff608b2784bef2c71a3f0",
  /** Production wrapped CSPR. */
  wcsprProductionPackageHash:
    "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e",
  tokenDecimals: 9,
  defaultGasMotes: 5_000_000_000,
} as const;

export function resolveDeltaConfig() {
  const wcspr =
    process.env.CASPER_DELTA_WCSPR_PACKAGE_HASH ??
    DELTA_TESTNET.wcsprPackageHash;
  return {
    marketPackageHash:
      process.env.CASPER_DELTA_MARKET_PACKAGE_HASH ??
      DELTA_TESTNET.marketPackageHash,
    wcsprPackageHash: wcspr.replace(/^hash-/, ""),
    longTokenPackageHash: DELTA_TESTNET.longTokenPackageHash,
    shortTokenPackageHash: DELTA_TESTNET.shortTokenPackageHash,
    tokenDecimals: DELTA_TESTNET.tokenDecimals,
    defaultGasMotes: DELTA_TESTNET.defaultGasMotes,
  };
}

export function wcsprHumanToRaw(amount: string): string {
  const normalized = amount.replace(/,/g, "").trim();
  const [whole = "0", frac = ""] = normalized.split(".");
  const fracPadded = frac.padEnd(9, "0").slice(0, 9);
  const raw = BigInt(whole || "0") * BigInt(10 ** 9) + BigInt(fracPadded || "0");
  return raw.toString();
}

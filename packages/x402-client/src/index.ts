import { promises as fs } from "fs";
import path from "path";
import { x402Client, x402HTTPClient, wrapFetchWithPayment } from "@x402/fetch";
import {
  toClientCasperSigner,
  type ClientCasperSigner,
} from "@make-software/casper-x402";
import { ExactCasperScheme } from "@make-software/casper-x402/exact/client";
import { KeyAlgorithm, PrivateKey } from "casper-js-sdk";

export interface X402PurchaseResult {
  listingId: string;
  content: string;
  priceHint?: string;
  skillPath: string;
  paid: boolean;
  settlementTxHash?: string;
  payerAccountHash?: string;
}

export interface X402ClientConfig {
  agentId: string;
  skillsDir: string;
  secretKeyPem: string;
  keyAlgorithm?: "ed25519" | "secp256k1";
  facilitatorUrl?: string;
  network?: string;
}

function createSignerFromPem(
  secretKeyPem: string,
  keyAlgorithm: "ed25519" | "secp256k1" = "ed25519",
): ClientCasperSigner {
  const algorithm =
    keyAlgorithm === "secp256k1"
      ? KeyAlgorithm.SECP256K1
      : KeyAlgorithm.ED25519;
  const privateKey = PrivateKey.fromPem(secretKeyPem, algorithm);
  return toClientCasperSigner(privateKey);
}

function extractSettlementTxHash(headers: Headers): string | undefined {
  try {
    const client = new x402HTTPClient(new x402Client());
    const paymentResponse = client.getPaymentSettleResponse((name) =>
      headers.get(name),
    );
    const raw = paymentResponse as Record<string, unknown> | null;
    if (!raw) return undefined;
    const tx =
      raw.transaction ??
      raw.transactionHash ??
      raw.transaction_hash ??
      raw.txHash ??
      raw.tx_hash;
    return typeof tx === "string" ? tx.replace(/^hash-/i, "") : undefined;
  } catch {
    return undefined;
  }
}

export async function purchaseCapability(
  config: X402ClientConfig,
  listing: {
    id: string;
    name: string;
    baseUrl: string;
    endpoint: string;
    priceHint?: string | null;
  },
): Promise<X402PurchaseResult> {
  const url = `${listing.baseUrl.replace(/\/$/, "")}${listing.endpoint}`;
  const signer = createSignerFromPem(
    config.secretKeyPem,
    config.keyAlgorithm ?? "ed25519",
  );
  const network = config.network ?? "casper:casper-test";

  const client = new x402Client().register(
    "casper:*",
    new ExactCasperScheme(signer),
  );
  const fetchWithPayment = wrapFetchWithPayment(fetch, client);

  let response: Response;
  try {
    response = await fetchWithPayment(url, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? `x402 purchase failed: ${error.message}`
        : "x402 purchase failed",
    );
  }

  const bodyText = await response.text();
  if (!response.ok) {
    throw new Error(
      `Capability provider returned ${response.status}: ${bodyText.slice(0, 300)}`,
    );
  }

  let contentBody = bodyText;
  try {
    const parsed = JSON.parse(bodyText) as { content?: string };
    if (typeof parsed.content === "string") {
      contentBody = parsed.content;
    }
  } catch {
    /* keep raw body */
  }

  const content = `# ${listing.name}\n\n${contentBody}\n`;
  const acquiredDir = path.join(config.skillsDir, "acquired");
  await fs.mkdir(acquiredDir, { recursive: true });

  const filename = `${listing.id}-${Date.now()}.md`;
  const skillPath = path.join(acquiredDir, filename);
  const settlementTxHash = extractSettlementTxHash(response.headers);

  const frontmatter = `---
source: x402
listingId: ${listing.id}
purchasedAt: ${new Date().toISOString()}
priceHint: ${listing.priceHint ?? "unknown"}
paid: true
settlementTxHash: ${settlementTxHash ?? "unknown"}
endpoint: ${url}
---

`;
  await fs.writeFile(skillPath, frontmatter + content, "utf8");

  return {
    listingId: listing.id,
    content,
    priceHint: listing.priceHint ?? undefined,
    skillPath,
    paid: true,
    settlementTxHash,
    payerAccountHash: signer.accountAddress(),
  };
}

export async function loadAgentSkills(skillsDir: string): Promise<string[]> {
  try {
    const files: string[] = [];
    async function walk(dir: string) {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) await walk(full);
        else if (entry.name.endsWith(".md")) files.push(full);
      }
    }
    await walk(skillsDir);
    const contents = await Promise.all(files.map((f) => fs.readFile(f, "utf8")));
    return contents.map((c, i) => `<!-- ${files[i]} -->\n${c}`);
  } catch {
    return [];
  }
}

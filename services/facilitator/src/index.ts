import { x402Facilitator } from "@x402/core/facilitator";
import type {
  PaymentPayload,
  PaymentRequirements,
  SettleResponse,
  VerifyResponse,
} from "@x402/core/types";
import { ExactCasperScheme } from "@make-software/casper-x402/exact/facilitator";
import { toFacilitatorCasperSigner } from "@make-software/casper-x402";
import { KeyAlgorithm, PrivateKey } from "casper-js-sdk";
import express from "express";
import { parseFacilitatorEnv, type NetworkKey } from "./config";

async function buildSigner(key: NetworkKey) {
  const algorithm =
    key.algorithm === "secp256k1"
      ? KeyAlgorithm.SECP256K1
      : KeyAlgorithm.ED25519;
  const privateKey = PrivateKey.fromPem(key.pem, algorithm);
  return toFacilitatorCasperSigner(privateKey, key.rpcUrl);
}

async function main() {
  const cfg = parseFacilitatorEnv();
  const app = express();
  app.use(express.json());

  const facilitator = new x402Facilitator()
    .onVerifyFailure(async (context) => {
      console.error("Verify failure", context);
    })
    .onSettleFailure(async (context) => {
      console.error("Settle failure", context);
    });

  for (const network of cfg.networks) {
    const key = cfg.keys[network];
    if (!key) {
      throw new Error(`No signing material for network ${network}`);
    }
    const signer = await buildSigner(key);
    facilitator.register(
      network,
      new ExactCasperScheme(signer, {
        limitedPaymentMotes: cfg.transactionPaymentMotes,
      }),
    );
    console.log(`network ${network} configured (algo=${key.algorithm})`);
  }

  app.post("/verify", async (req, res) => {
    try {
      const { paymentPayload, paymentRequirements } = req.body as {
        paymentPayload: PaymentPayload;
        paymentRequirements: PaymentRequirements;
      };
      if (!paymentPayload || !paymentRequirements) {
        return res.status(400).json({
          error: "Missing paymentPayload or paymentRequirements",
        });
      }
      const response: VerifyResponse = await facilitator.verify(
        paymentPayload,
        paymentRequirements,
      );
      res.json(response);
    } catch (error) {
      console.error("Verify error:", error);
      res.status(500).json({
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  app.post("/settle", async (req, res) => {
    try {
      const { paymentPayload, paymentRequirements } = req.body;
      if (!paymentPayload || !paymentRequirements) {
        return res.status(400).json({
          error: "Missing paymentPayload or paymentRequirements",
        });
      }
      const response: SettleResponse = await facilitator.settle(
        paymentPayload as PaymentPayload,
        paymentRequirements as PaymentRequirements,
      );
      res.json(response);
    } catch (error) {
      console.error("Settle error:", error);
      if (
        error instanceof Error &&
        error.message.includes("Settlement aborted:")
      ) {
        return res.json({
          success: false,
          errorReason: error.message.replace("Settlement aborted: ", ""),
          network:
            (req.body as { paymentPayload?: { network?: string } })
              ?.paymentPayload?.network ?? "unknown",
        } as SettleResponse);
      }
      res.status(500).json({
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  app.get("/supported", async (_req, res) => {
    try {
      res.json(facilitator.getSupported());
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", networks: cfg.networks });
  });

  app.listen(cfg.port, () => {
    console.log(`x402 facilitator listening on http://localhost:${cfg.port}`);
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

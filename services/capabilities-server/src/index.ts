import cors from "cors";
import { config as loadEnv } from "dotenv";
import express from "express";
import { paymentMiddleware, x402ResourceServer } from "@x402/express";
import { ExactCasperScheme } from "@make-software/casper-x402/exact/server";
import { HTTPFacilitatorClient, type FacilitatorConfig } from "@x402/core/server";
import type { AssetAmount } from "@x402/core/types";
import {
  capabilityIdFromPath,
  loadCapabilityContent,
} from "./content";
import { parseCapabilitiesServerEnv } from "./config";

loadEnv();

async function main() {
  const cfg = parseCapabilitiesServerEnv();

  const facilitatorConfig: FacilitatorConfig = { url: cfg.facilitatorURL };
  const facilitatorClient = new HTTPFacilitatorClient(facilitatorConfig);

  const casperScheme = new ExactCasperScheme()
    .registerAsset(cfg.chainID, cfg.assetPackage, cfg.assetDecimals)
    .registerMoneyParser((price) => {
      const match = String(price).match(/^\$?(\d+(?:\.\d+)?)/);
      if (!match) return Promise.resolve(null);
      const amount = Math.round(Number(match[1]) * 10 ** cfg.assetDecimals);
      const assetAmount: AssetAmount = {
        asset: cfg.assetPackage,
        amount: String(amount),
        extra: {
          name: cfg.assetName,
          symbol: cfg.assetSymbol,
          version: "1",
          decimals: String(cfg.assetDecimals),
        },
      };
      return Promise.resolve(assetAmount);
    });

  const paymentRoutes = Object.fromEntries(
    cfg.routes.map((route) => [
      `GET ${route.path}`,
      {
        accepts: [
          {
            scheme: "exact",
            price: route.price,
            network: cfg.chainID,
            payTo: cfg.payeeAddress,
          },
        ],
        description: route.description,
        mimeType: route.mimeType,
      },
    ]),
  );

  const app = express();
  app.use(
    cors({
      origin: "*",
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: [
        "Accept",
        "Authorization",
        "Content-Type",
        "Origin",
        "Payment-Signature",
      ],
      exposedHeaders: ["PAYMENT-REQUIRED", "PAYMENT-RESPONSE"],
      maxAge: 24 * 60 * 60,
    }),
  );

  app.use(
    paymentMiddleware(
      paymentRoutes,
      new x402ResourceServer(facilitatorClient).register(
        cfg.chainID,
        casperScheme,
      ),
    ),
  );

  for (const route of cfg.routes) {
    app.get(route.path, async (req, res) => {
      try {
        const capabilityId = capabilityIdFromPath(route.path);
        const payload = await loadCapabilityContent(capabilityId);
        res.json(payload);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        res.status(500).json({ error: message });
      }
    });
  }

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      chain: cfg.chainID,
      routes: cfg.routes.map((r) => r.path),
    });
  });

  app.listen(cfg.port, () => {
    console.log(
      `capabilities-server listening on http://localhost:${cfg.port}`,
    );
    console.log(`facilitator: ${cfg.facilitatorURL}`);
    console.log(`payee: ${cfg.payeeAddress}`);
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

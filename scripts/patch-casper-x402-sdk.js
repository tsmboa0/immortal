#!/usr/bin/env node
/**
 * @make-software/casper-x402@1.0.0 bundles expect casper-js-sdk default export,
 * but casper-js-sdk 5.0.12 exposes named ESM/CJS exports with __esModule only.
 */
import { promises as fs } from "fs";
import path from "path";

const pkgRoot = path.join(
  process.cwd(),
  "node_modules",
  "@make-software",
  "casper-x402",
  "dist",
  "cjs",
);

async function walk(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (entry.name.endsWith(".js")) await patchFile(full);
  }
}

async function patchFile(file) {
  const original = await fs.readFile(file, "utf8");
  const patched = original
    .replace(/import_casper_js_sdk2\.default/g, "import_casper_js_sdk2")
    .replace(/import_casper_js_sdk\.default/g, "import_casper_js_sdk");
  if (patched !== original) {
    await fs.writeFile(file, patched, "utf8");
    console.log(`patched ${path.relative(process.cwd(), file)}`);
  }
}

async function main() {
  try {
    await fs.access(pkgRoot);
  } catch {
    console.warn(
      `[patch-casper-x402-sdk] skip: ${pkgRoot} not found (casper-x402 not installed)`,
    );
    return;
  }

  await walk(pkgRoot);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

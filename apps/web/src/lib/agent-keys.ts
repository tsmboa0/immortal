import { promises as fs } from "fs";
import path from "path";
import { CASPER_ED25519_TAG } from "@/lib/casper-keys";
import { generateAgentKeyPair } from "@immortal/agent-runtime";

export function getRepoRoot(): string {
  return process.env.IMMORTAL_REPO_ROOT ?? path.join(process.cwd(), "../..");
}

export function getDataRoot(): string {
  return process.env.IMMORTAL_DATA_ROOT ?? path.join(getRepoRoot(), "data");
}

export function getSkillsRoot(): string {
  return path.join(getRepoRoot(), "skills");
}

export async function generateKeyPair(): Promise<{
  publicKeyHex: string;
  secretKeyPem: string;
}> {
  const { publicKeyHex, secretKeyPem } = generateAgentKeyPair();
  if (
    !publicKeyHex.startsWith(CASPER_ED25519_TAG) ||
    publicKeyHex.length !== 66
  ) {
    throw new Error("Generated key has unexpected Casper public key format");
  }
  return { publicKeyHex, secretKeyPem };
}

import { BUNDLED_SKILL_FILES, ensureAgentSkills } from "@immortal/agent-tools";

export async function copyBaseSkills(destDir: string) {
  await ensureAgentSkills(destDir);
}

import { promises as fs, accessSync } from "fs";
import path from "path";

/** Bundled skills copied to each agent; synced on cycle if missing. */
export const BUNDLED_SKILL_FILES = [
  "casper-cloud.md",
  "casper-trade.md",
  "casper-defi-strategies.md",
  "wise-lending.md",
  "casper-rwa-intel.md",
  "casper-delta.md",
  "cspr-guru-predictions.md",
  "odra.md",
  "casper-deploy.md",
  "casper-docs.md",
];

const SKILLS_MARKER = "casper-trade.md";

/** Locate repo `skills/` whether cwd is web, worker, or repo root. */
export function resolveBundledSkillsRoot(): string {
  if (process.env.IMMORTAL_REPO_ROOT) {
    return path.join(process.env.IMMORTAL_REPO_ROOT, "skills");
  }

  let dir = process.cwd();
  for (let depth = 0; depth < 8; depth++) {
    const skillsDir = path.join(dir, "skills");
    const marker = path.join(skillsDir, SKILLS_MARKER);
    try {
      accessSync(marker);
      return skillsDir;
    } catch {
      /* try parent */
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  return path.join(process.cwd(), "skills");
}

async function needsSkillCopy(src: string, dest: string): Promise<boolean> {
  try {
    await fs.access(dest);
  } catch {
    return true;
  }

  try {
    const [srcStat, destStat] = await Promise.all([fs.stat(src), fs.stat(dest)]);
    if (srcStat.mtimeMs > destStat.mtimeMs) return true;
    if (srcStat.size !== destStat.size) return true;

    const destHead = (await fs.readFile(dest, "utf8")).slice(0, 80);
    if (destHead.includes("Skill file pending")) return true;
  } catch {
    return true;
  }

  return false;
}

export type EnsureAgentSkillsResult = {
  copied: string[];
  skipped: string[];
  missing: string[];
};

/** Copy bundled skills into an agent directory (missing or outdated). */
export async function ensureAgentSkills(
  skillsPath: string | null,
): Promise<EnsureAgentSkillsResult> {
  const result: EnsureAgentSkillsResult = {
    copied: [],
    skipped: [],
    missing: [],
  };

  if (!skillsPath) return result;

  const skillsRoot = resolveBundledSkillsRoot();
  await fs.mkdir(skillsPath, { recursive: true });

  for (const file of BUNDLED_SKILL_FILES) {
    const src = path.join(skillsRoot, file);
    const dest = path.join(skillsPath, file);

    try {
      await fs.access(src);
    } catch {
      result.missing.push(file);
      continue;
    }

    try {
      if (!(await needsSkillCopy(src, dest))) {
        result.skipped.push(file);
        continue;
      }
      await fs.copyFile(src, dest);
      result.copied.push(file);
    } catch (error) {
      result.missing.push(file);
      console.warn(
        `[skills] Failed to sync ${file} → ${dest}:`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  await fs.mkdir(path.join(skillsPath, "acquired"), { recursive: true });

  if (result.copied.length > 0) {
    console.log(
      `[skills] Synced to ${skillsPath}: ${result.copied.join(", ")}`,
    );
  }

  return result;
}

export async function listSkills(skillsPath: string | null) {
  if (!skillsPath) return { skills: [], message: "No skills directory configured" };

  const skills: { name: string; relativePath: string }[] = [];

  async function walk(dir: string, prefix = "") {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full, rel);
      else if (entry.name.endsWith(".md"))
        skills.push({ name: entry.name, relativePath: rel });
    }
  }

  await walk(skillsPath);
  return { skills, count: skills.length };
}

/** Drop YAML frontmatter — saves tokens; metadata is not needed in the LLM context. */
export function stripSkillFrontmatter(content: string): string {
  if (!content.startsWith("---")) return content;
  const end = content.indexOf("\n---", 3);
  if (end === -1) return content;
  return content.slice(end + 4).trimStart();
}

export async function readSkill(
  skillsPath: string | null,
  relativePath: string,
  options?: { maxChars?: number },
) {
  if (!skillsPath) return { error: "No skills directory configured" };

  const normalized = relativePath.replace(/^\/+/, "").replace(/\.\./g, "");
  const full = path.join(skillsPath, normalized);
  if (!full.startsWith(path.resolve(skillsPath))) {
    return { error: "Invalid skill path" };
  }

  const maxChars = options?.maxChars ?? 12_000;

  try {
    const raw = await fs.readFile(full, "utf8");
    const body = stripSkillFrontmatter(raw);
    const truncated =
      body.length > maxChars
        ? `${body.slice(0, maxChars)}\n\n… [truncated]`
        : body;
    return { path: normalized, content: truncated };
  } catch {
    return { error: `Skill not found: ${normalized}` };
  }
}

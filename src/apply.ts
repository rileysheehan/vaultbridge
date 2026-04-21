import { writeFileSync, mkdirSync, existsSync, readdirSync } from "fs";
import { join } from "path";
import { confirm, choose, remapPath } from "./prompt.js";
import { getVaultFolders } from "./export.js";
import type { VaultExport, VaultInfo } from "./types.js";

const SKIP_PLUGINS = new Set(["obsidian-local-rest-api", "readwise-official"]);

function isPathLike(value: unknown): value is string {
  if (typeof value !== "string") return false;
  return /^[\w\s\-]+(\/[\w\s\-]+)+$/.test(value) || /^\d\s*-\s*\w/.test(value);
}

function flattenObject(
  obj: Record<string, unknown>,
  prefix = ""
): Array<{ key: string; value: unknown }> {
  const entries: Array<{ key: string; value: unknown }> = [];
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (
      v !== null &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      Object.keys(v as object).length > 0 &&
      Object.keys(v as object).length <= 20
    ) {
      entries.push(...flattenObject(v as Record<string, unknown>, key));
    } else {
      entries.push({ key, value: v });
    }
  }
  return entries;
}

async function remapPathsInValue(
  value: unknown,
  targetFolders: string[]
): Promise<unknown> {
  if (typeof value === "string" && isPathLike(value)) {
    if (!targetFolders.includes(value)) {
      return remapPath(value, targetFolders);
    }
    return value;
  }
  if (Array.isArray(value)) {
    const result = [];
    for (const item of value) {
      result.push(await remapPathsInValue(item, targetFolders));
    }
    return result.filter((v) => v !== null);
  }
  if (value !== null && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const remapped = await remapPathsInValue(v, targetFolders);
      if (remapped !== null) result[k] = remapped;
    }
    return result;
  }
  return value;
}

async function reviewSettings(
  data: Record<string, unknown>,
  targetFolders: string[]
): Promise<Record<string, unknown>> {
  const mode = await choose("Allowlist or blocklist?", ["allowlist", "blocklist"]);
  const entries = flattenObject(data);
  const selected: Record<string, unknown> = {};

  console.log();
  for (const { key, value } of entries) {
    const display = JSON.stringify(value);
    const truncated = display.length > 80 ? display.slice(0, 77) + "..." : display;
    const include = mode === "allowlist"
      ? await confirm(`  include  ${key}: ${truncated}`, false)
      : !(await confirm(`  exclude  ${key}: ${truncated}`, false));

    if (include) {
      const remapped = await remapPathsInValue(value, targetFolders);
      if (remapped !== null) selected[key] = remapped;
    }
  }

  // Reconstruct nested structure from flat keys
  const result: Record<string, unknown> = {};
  for (const [flatKey, value] of Object.entries(selected)) {
    const parts = flatKey.split(".");
    let cursor = result;
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i] as string;
      if (!(part in cursor)) cursor[part] = {};
      cursor = cursor[part] as Record<string, unknown>;
    }
    cursor[parts[parts.length - 1] as string] = value;
  }
  return result;
}

function writeJson(path: string, data: unknown) {
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n", "utf8");
}

export async function applyExport(exportData: VaultExport, targetVaultPath: string) {
  const obsidianPath = join(targetVaultPath, ".obsidian");
  if (!existsSync(obsidianPath)) {
    mkdirSync(obsidianPath, { recursive: true });
  }

  const targetFolders = getVaultFolders(targetVaultPath);

  console.log("\n━━━ Root Configs ━━━\n");
  for (const [file, data] of Object.entries(exportData.rootConfigs)) {
    const apply = await confirm(`Apply ${file}?`);
    if (!apply) {
      const review = await confirm(`  Review ${file} key by key?`, false);
      if (review) {
        const filtered = await reviewSettings(data, targetFolders);
        if (Object.keys(filtered).length > 0) {
          const remapped = await remapPathsInValue(filtered, targetFolders) as Record<string, unknown>;
          writeJson(join(obsidianPath, file), remapped);
          console.log(`  ✓ Written (partial)`);
        }
      }
      continue;
    }
    const remapped = await remapPathsInValue(data, targetFolders) as Record<string, unknown>;
    writeJson(join(obsidianPath, file), remapped);
    console.log(`  ✓ Written`);
  }

  console.log("\n━━━ Plugin List ━━━\n");
  const applyEnabled = await confirm("Apply enabled plugins list?");
  if (applyEnabled) {
    const filtered = exportData.plugins.enabled.filter((id) => !SKIP_PLUGINS.has(id));
    writeJson(join(obsidianPath, "community-plugins.json"), filtered);
    console.log(`  ✓ Written (${filtered.length} plugins, skipped: ${[...SKIP_PLUGINS].join(", ")})`);
  }

  console.log("\n━━━ Plugin Settings ━━━\n");
  for (const plugin of exportData.plugins.settings) {
    if (SKIP_PLUGINS.has(plugin.id)) {
      console.log(`  Skipping ${plugin.id} (always manual)`);
      continue;
    }

    if (plugin.data === null) {
      console.log(`  ${plugin.id}: no stored settings, skipping`);
      continue;
    }

    const pluginDir = join(obsidianPath, "plugins", plugin.id);
    const apply = await confirm(`Apply settings for ${plugin.id}?`);

    if (!apply) {
      const review = await confirm(`  Review ${plugin.id} settings key by key?`, false);
      if (review) {
        const filtered = await reviewSettings(plugin.data, targetFolders);
        if (Object.keys(filtered).length > 0) {
          mkdirSync(pluginDir, { recursive: true });
          const remapped = await remapPathsInValue(filtered, targetFolders) as Record<string, unknown>;
          writeJson(join(pluginDir, "data.json"), remapped);
          console.log(`  ✓ Written (partial)`);
        }
      }
      continue;
    }

    mkdirSync(pluginDir, { recursive: true });
    const remapped = await remapPathsInValue(plugin.data, targetFolders) as Record<string, unknown>;
    writeJson(join(pluginDir, "data.json"), remapped);
    console.log(`  ✓ Written`);
  }

  console.log("\n━━━ Done ━━━\n");
  console.log("Restart Obsidian to apply changes.");
}

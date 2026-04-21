import { readFileSync, readdirSync, existsSync, statSync } from "fs";
import { join } from "path";
import type { VaultExport, PluginExport } from "./types.js";

const ROOT_CONFIGS = [
  "app.json",
  "appearance.json",
  "core-plugins.json",
  "hotkeys.json",
  "command-palette.json",
  "daily-notes.json",
  "graph.json",
  "types.json",
];

function readJson(path: string): Record<string, unknown> | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function getVaultFolders(vaultPath: string): string[] {
  const folders: string[] = [];
  function walk(dir: string, prefix: string) {
    for (const entry of readdirSync(dir)) {
      if (entry.startsWith(".")) continue;
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        const rel = prefix ? `${prefix}/${entry}` : entry;
        folders.push(rel);
        walk(full, rel);
      }
    }
  }
  walk(vaultPath, "");
  return folders;
}

export function exportVault(vaultPath: string): VaultExport {
  const obsidianPath = join(vaultPath, ".obsidian");
  if (!existsSync(obsidianPath)) {
    throw new Error(`No .obsidian directory found at ${vaultPath}`);
  }

  const rootConfigs: Record<string, Record<string, unknown>> = {};
  for (const file of ROOT_CONFIGS) {
    const data = readJson(join(obsidianPath, file));
    if (data) rootConfigs[file] = data;
  }

  const enabledPlugins = (readJson(join(obsidianPath, "community-plugins.json")) ?? []) as string[];
  const pluginsPath = join(obsidianPath, "plugins");
  const pluginSettings: PluginExport[] = [];

  if (existsSync(pluginsPath)) {
    for (const id of readdirSync(pluginsPath)) {
      const dataPath = join(pluginsPath, id, "data.json");
      pluginSettings.push({ id, data: readJson(dataPath) });
    }
  }

  return {
    exportedAt: new Date().toISOString(),
    sourceVault: vaultPath,
    rootConfigs,
    plugins: {
      enabled: enabledPlugins,
      settings: pluginSettings,
    },
  };
}

export { getVaultFolders };

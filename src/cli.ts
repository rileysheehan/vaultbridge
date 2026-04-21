#!/usr/bin/env node
import { writeFileSync, readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { exportVault } from "./export.js";
import { applyExport } from "./apply.js";
import { confirm, choose, ask, close } from "./prompt.js";
import type { VaultExport } from "./types.js";

const [, , command, ...args] = process.argv;

const HELP = `
VaultBridge — Obsidian vault settings migration tool

Usage:
  vaultbridge                                       Interactive guided mode
  vaultbridge bridge <source-vault> <target-vault>  Copy settings between vaults (same machine)
  vaultbridge export <vault-path> [output-file]     Export settings to a file
  vaultbridge apply  <export-file> <target-vault>   Apply an exported settings file

Examples:
  vaultbridge
  vaultbridge bridge ~/Iridium ~/Technetium
  vaultbridge export ~/Iridium iridium-export.json
  vaultbridge apply iridium-export.json ~/Technetium
`;

async function runExport() {
  const vaultPath = resolve(args[0] ?? (await ask("Source vault path: ")));
  const outputPath = args[1]
    ? resolve(args[1])
    : `vaultbridge-export-${new Date().toISOString().slice(0, 10)}.json`;

  console.log(`\nExporting ${vaultPath}...`);
  const data = exportVault(vaultPath);
  writeFileSync(outputPath, JSON.stringify(data, null, 2) + "\n", "utf8");
  console.log(`✓ Exported to ${outputPath}`);
  console.log(`  ${Object.keys(data.rootConfigs).length} root configs`);
  console.log(`  ${data.plugins.enabled.length} enabled plugins`);
  console.log(`  ${data.plugins.settings.filter((p) => p.data !== null).length} plugins with settings`);
  console.log(`\nTransfer this file to your other machine, then run:`);
  console.log(`  vaultbridge apply ${outputPath} <target-vault-path>\n`);
}

async function runApply() {
  const exportFile = resolve(args[0] ?? (await ask("Export file path: ")));
  const targetPath = resolve(args[1] ?? (await ask("Target vault path: ")));

  if (!existsSync(exportFile)) { console.error(`Export file not found: ${exportFile}`); process.exit(1); }
  if (!existsSync(targetPath)) { console.error(`Target vault not found: ${targetPath}`); process.exit(1); }

  const exportData = JSON.parse(readFileSync(exportFile, "utf8")) as VaultExport;
  await applyExport(exportData, targetPath);
}

async function runBridge() {
  const sourcePath = resolve(args[0] ?? (await ask("Source vault path: ")));
  const targetPath = resolve(args[1] ?? (await ask("Target vault path: ")));

  if (!existsSync(sourcePath)) { console.error(`Source vault not found: ${sourcePath}`); process.exit(1); }
  if (!existsSync(targetPath)) { console.error(`Target vault not found: ${targetPath}`); process.exit(1); }

  console.log(`\nReading ${sourcePath}...`);
  const exportData = exportVault(sourcePath);
  console.log(`  ${Object.keys(exportData.rootConfigs).length} root configs`);
  console.log(`  ${exportData.plugins.enabled.length} enabled plugins`);
  console.log(`  ${exportData.plugins.settings.filter((p) => p.data !== null).length} plugins with settings\n`);

  await applyExport(exportData, targetPath);
}

async function runGuided() {
  console.log("\nVaultBridge — Obsidian vault settings migration tool\n");

  const scenario = await choose("What would you like to do?", [
    "Bridge: copy settings between two vaults on this machine",
    "Export: save settings to a file (for use on another machine)",
    "Apply: apply a previously exported settings file to a vault",
  ]);

  console.log();
  if (scenario.startsWith("Bridge")) await runBridge();
  else if (scenario.startsWith("Export")) await runExport();
  else await runApply();
}

async function main() {
  if (!command || command === "help" || command === "--help" || command === "-h") {
    if (!command) { await runGuided(); return; }
    console.log(HELP);
    return;
  }
  if (command === "bridge") await runBridge();
  else if (command === "export") await runExport();
  else if (command === "apply") await runApply();
  else { console.error(`Unknown command: ${command}`); console.log(HELP); process.exit(1); }
}

main()
  .catch((err) => { console.error(err instanceof Error ? err.message : err); process.exit(1); })
  .finally(close);

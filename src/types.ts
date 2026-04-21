export interface PluginExport {
  id: string;
  data: Record<string, unknown> | null; // null = defaults only, no data.json
}

export interface VaultExport {
  exportedAt: string;
  sourceVault: string;
  rootConfigs: Record<string, Record<string, unknown>>;
  plugins: {
    enabled: string[];
    settings: PluginExport[];
  };
}

export interface VaultInfo {
  path: string;
  folders: string[];
  obsidianPath: string;
}

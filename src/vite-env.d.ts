/// <reference types="vite/client" />

interface VaultNote {
  path: string;
  title: string;
  tags: string[];
  links: string[];
}

interface ElectronAPI {
  vaultSelectFolder: () => Promise<string | null>;
  vaultIndex: (vaultPath: string) => Promise<{ notes: VaultNote[]; tags: string[] }>;
  vaultSaveNote: (vaultPath: string, relativePath: string, content: string) => Promise<{ ok: boolean; path: string }>;
  vaultReadNote: (vaultPath: string, relativePath: string) => Promise<string | null>;
  vaultSelectTemplate: (vaultPath: string) => Promise<string | null>;
  getVersion: () => Promise<string>;
  openMicrophoneSettings: () => Promise<void>;
  askForMicrophoneAccess: () => Promise<{ granted: boolean }>;
  configGet: () => Promise<{ vaultPath?: string; openaiApiKey?: string; templatePath?: string; languageCode?: string }>;
  configSet: (config: { vaultPath?: string; openaiApiKey?: string; templatePath?: string; languageCode?: string }) => Promise<{ vaultPath?: string; openaiApiKey?: string; templatePath?: string; languageCode?: string }>;
  transcribe: (apiKey: string, audioBase64: string) => Promise<{ text?: string; error?: string }>;
  summarizeAndSuggest: (params: {
    apiKey: string;
    transcript: string;
    noteTitles: string[];
    vaultTags: string[];
  }) => Promise<
    | { summary: string; suggestedTags: string[]; suggestedLinks: string[] }
    | { error: string }
  >;
  extractSections: (params: {
    apiKey: string;
    transcript: string;
    sectionNames: string[];
  }) => Promise<Record<string, string> | { error: string }>;
}


declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

export {};

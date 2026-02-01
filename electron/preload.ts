import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  vaultSelectFolder: () => ipcRenderer.invoke('vault:select-folder'),
  vaultIndex: (vaultPath: string) => ipcRenderer.invoke('vault:index', vaultPath),
  vaultSaveNote: (vaultPath: string, relativePath: string, content: string) =>
    ipcRenderer.invoke('vault:save-note', vaultPath, relativePath, content),
  vaultReadNote: (vaultPath: string, relativePath: string) =>
    ipcRenderer.invoke('vault:read-note', vaultPath, relativePath),
  vaultSelectTemplate: (vaultPath: string) => ipcRenderer.invoke('vault:select-template', vaultPath),
  getVersion: () => ipcRenderer.invoke('app:get-version'),
  openMicrophoneSettings: () => ipcRenderer.invoke('open-microphone-settings'),
  askForMicrophoneAccess: () => ipcRenderer.invoke('ask-for-microphone-access'),
  configGet: () => ipcRenderer.invoke('config:get'),
  configSet: (config: { vaultPath?: string; openaiApiKey?: string; templatePath?: string; languageCode?: string }) =>
    ipcRenderer.invoke('config:set', config),
  transcribe: (apiKey: string, audioBase64: string, language?: string) =>
    ipcRenderer.invoke('ai:transcribe', { apiKey, audioBase64, language }),
  summarizeAndSuggest: (params: {
    apiKey: string;
    transcript: string;
    noteTitles: string[];
    vaultTags: string[];
  }) => ipcRenderer.invoke('ai:summarize-and-suggest', params),
  extractSections: (params: {
    apiKey: string;
    transcript: string;
    sectionNames: string[];
  }) => ipcRenderer.invoke('ai:extract-sections', params),
});

import { app, BrowserWindow, Tray, nativeImage, ipcMain, dialog, shell, systemPreferences } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import matter from 'gray-matter';

app.commandLine.appendSwitch('log-level', '3');

const isDev = process.env.NODE_ENV !== 'production';
let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;

const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;

function getWindowPosition(): { x: number; y: number } {
  const windowBounds = mainWindow!.getBounds();
  const trayBounds = tray!.getBounds();
  const x = Math.round(trayBounds.x + trayBounds.width / 2 - windowBounds.width / 2);
  const y = Math.round(trayBounds.y + trayBounds.height);
  return { x, y };
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 380,
    height: 520,
    show: false,
    frame: true,
    fullscreenable: false,
    resizable: true,
    transparent: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // Don't hide on blur: mic permission dialog steals focus and would close the window
  mainWindow.on('blur', () => {});

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Embedded 22x22 document/note icon (black on transparent) – used when tray files are missing
const FALLBACK_TRAY_ICON =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABYAAAAWCMS0bDsAAAAAAAAAJ0lEQVR42mNgGMrgP4l41OBRg8k0lBwXE23pqMGjBo8aPBAGDw0AACAEF/f8OWf2AAAAAElFTkSuQmCC';

function createTray(): void {
  // In dev, __dirname is dist-electron and app.getAppPath() is project root – use that so public/ is found.
  const dir = isDev
    ? path.join(app.getAppPath(), 'public')
    : path.resolve(__dirname, '../dist');
  const isMac = process.platform === 'darwin';
  // macOS menu bar: use file named *Template.png so the system tints it (visible on light and dark menu bar).
  const templatePath = path.join(dir, isMac ? 'tray-iconTemplate.png' : 'tray-icon.png');
  let icon = nativeImage.createFromPath(templatePath);
  if (icon.isEmpty()) {
    icon = nativeImage.createFromPath(path.join(dir, 'tray-icon.png'));
  }
  if (icon.isEmpty()) {
    icon = nativeImage.createFromDataURL(FALLBACK_TRAY_ICON);
  }
  // On macOS, mark as template so black pixels are tinted (white on dark menu bar).
  if (isMac && !icon.isEmpty()) {
    icon.setTemplateImage(true);
  }
  const resized = icon.resize({ width: 22, height: 22 });
  if (isMac && resized && !resized.isEmpty()) {
    resized.setTemplateImage(true);
  }
  tray = new Tray(resized);
  tray.setToolTip('Dianote – Voice journal to Obsidian');
  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.hide();
      } else {
        const { x, y } = getWindowPosition();
        mainWindow.setPosition(x, y);
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });
}

app.whenReady().then(() => {
  app.setName('Dianote');
  createWindow();
  createTray();

  app.on('window-all-closed', () => {
    // Prevent quit when window closes (menubar app)
  });
});

// ---------- IPC: Obsidian vault ----------

function resolveVaultPath(vaultPath: string): string {
  if (!vaultPath || typeof vaultPath !== 'string') return vaultPath;
  const trimmed = vaultPath.trim();
  if (trimmed.startsWith('~')) {
    return path.join(os.homedir(), trimmed.slice(1).replace(/^\//, ''));
  }
  return trimmed;
}

function getAllMarkdownFiles(dir: string, baseDir: string): string[] {
  const results: string[] = [];
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name !== '.obsidian' && ent.name !== '.trash') {
        results.push(...getAllMarkdownFiles(full, baseDir));
      }
    } else if (ent.name.endsWith('.md')) {
      results.push(path.relative(baseDir, full));
    }
  }
  return results;
}

function getTitleFromPath(filePath: string): string {
  return path.basename(filePath, '.md');
}

function extractTagsAndTitle(content: string): { title: string; tags: string[] } {
  const parsed = matter(content);
  const tags: string[] = [];
  if (parsed.data?.tags) {
    const t = parsed.data.tags;
    tags.push(...(Array.isArray(t) ? t : [t]));
  }
  const body = parsed.content || '';
  const tagMatches = body.matchAll(/#([a-zA-Z][\w/-]*)/g);
  for (const m of tagMatches) {
    if (!tags.includes(m[1])) tags.push(m[1]);
  }
  const h1 = body.match(/^#\s+(.+)$/m);
  const title = (parsed.data?.title as string) || (h1 ? h1[1] : '') || getTitleFromPath('');
  return { title: title.trim() || 'Untitled', tags };
}

function extractWikilinks(content: string): string[] {
  const links = new Set<string>();
  const matches = content.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g);
  for (const m of matches) {
    links.add(m[1].trim());
  }
  return Array.from(links);
}

ipcMain.handle('vault:select-folder', async () => {
  const result = await dialog.showOpenDialog({
    properties: ['openDirectory'],
    title: 'Select Obsidian vault folder',
  });
  if (result.canceled) return null;
  return result.filePaths[0];
});

ipcMain.handle('vault:index', async (_event, vaultPath: string) => {
  const resolved = resolveVaultPath(vaultPath);
  if (!resolved || !fs.existsSync(resolved)) {
    return { notes: [], tags: [] };
  }
  const files = getAllMarkdownFiles(resolved, resolved);
  const notes: { path: string; title: string; tags: string[]; links: string[] }[] = [];
  const allTags = new Set<string>();

  for (const rel of files) {
    const full = path.join(resolved, rel);
    let content: string;
    try {
      content = fs.readFileSync(full, 'utf-8');
    } catch {
      continue;
    }
    const { title, tags } = extractTagsAndTitle(content);
    const links = extractWikilinks(content);
    notes.push({ path: rel, title, tags, links });
    tags.forEach((t) => allTags.add(t));
  }

  return {
    notes,
    tags: Array.from(allTags),
  };
});

ipcMain.handle('vault:save-note', async (_event, vaultPath: string, relativePath: string, content: string) => {
  const resolved = resolveVaultPath(vaultPath);
  const full = path.join(resolved, relativePath);
  const dir = path.dirname(full);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(full, content, 'utf-8');
  return { ok: true, path: relativePath };
});

ipcMain.handle('vault:read-note', async (_event, vaultPath: string, relativePath: string) => {
  if (!vaultPath || !relativePath) return null;
  const resolved = resolveVaultPath(vaultPath);
  const normalized = relativePath.trim().replace(/\\/g, '/');
  const full = path.join(resolved, normalized);
  try {
    if (!fs.existsSync(full)) return null;
    return fs.readFileSync(full, 'utf-8');
  } catch {
    return null;
  }
});

ipcMain.handle('vault:select-template', async (_event, vaultPath: string) => {
  const resolved = resolveVaultPath(vaultPath);
  if (!resolved || !fs.existsSync(resolved)) return null;
  const result = await dialog.showOpenDialog({
    defaultPath: resolved,
    properties: ['openFile'],
    title: 'Select journal template (Markdown)',
    filters: [{ name: 'Markdown', extensions: ['md'] }],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const full = result.filePaths[0];
  if (!full.startsWith(resolved)) return null;
  return path.relative(resolved, full);
});

ipcMain.handle('open-microphone-settings', async () => {
  if (process.platform === 'darwin') {
    await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone');
  }
});

ipcMain.handle('ask-for-microphone-access', async () => {
  if (process.platform !== 'darwin') return { granted: false };
  try {
    const granted = await systemPreferences.askForMediaAccess('microphone');
    return { granted };
  } catch {
    return { granted: false };
  }
});

ipcMain.handle('app:get-version', () => app.getVersion());

// ---------- Config (vault path, API key) ----------
const getConfigPath = () => path.join(app.getPath('userData'), 'config.json');

interface AppConfig {
  vaultPath?: string;
  openaiApiKey?: string;
  templatePath?: string;
  languageCode?: string;
}

function readConfig(): AppConfig {
  try {
    const data = fs.readFileSync(getConfigPath(), 'utf-8');
    return JSON.parse(data) as AppConfig;
  } catch {
    return {};
  }
}

ipcMain.handle('config:get', () => readConfig());

ipcMain.handle('config:set', (_event, config: Partial<AppConfig>) => {
  const current = readConfig();
  const next = { ...current, ...config };
  fs.writeFileSync(getConfigPath(), JSON.stringify(next, null, 2), 'utf-8');
  return next;
});

// ---------- OpenAI: Whisper (transcribe) + GPT (summarize & suggest) ----------
ipcMain.handle(
  'ai:transcribe',
  async (
    _event,
    { apiKey, audioBase64, language: transcribeLanguage }: { apiKey: string; audioBase64: string; language?: string }
  ): Promise<{ text: string } | { error: string }> => {
    if (!apiKey) return { error: 'OpenAI API key is required' };
    const tempPath = path.join(os.tmpdir(), `dianote-${Date.now()}.webm`);
    try {
      fs.writeFileSync(tempPath, Buffer.from(audioBase64, 'base64'));
      const OpenAI = (await import('openai')).default;
      const openai = new OpenAI({ apiKey });
      const transcript = await openai.audio.transcriptions.create({
        file: fs.createReadStream(tempPath),
        model: 'whisper-1',
        ...(transcribeLanguage && { language: transcribeLanguage }),
      });
      return { text: transcript.text };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return { error: message };
    } finally {
      try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      } catch {
        // ignore
      }
    }
  }
);

ipcMain.handle(
  'ai:summarize-and-suggest',
  async (
    _event,
    {
      apiKey,
      transcript,
      noteTitles,
      vaultTags,
    }: {
      apiKey: string;
      transcript: string;
      noteTitles: string[];
      vaultTags: string[];
    }
  ): Promise<
    | { summary: string; suggestedTags: string[]; suggestedLinks: string[] }
    | { error: string }
  > => {
    if (!apiKey) return { error: 'OpenAI API key is required' };
    if (!transcript.trim()) return { summary: '', suggestedTags: [], suggestedLinks: [] };
    try {
      const OpenAI = (await import('openai')).default;
      const openai = new OpenAI({ apiKey });
      const titlesList = noteTitles.slice(0, 200).join(', ');
      const tagsList = vaultTags.slice(0, 100).join(', ');
      const prompt = `You are helping format a voice journal entry for Obsidian.

Transcript of the journal entry:
"""
${transcript.slice(0, 6000)}
"""

Existing note titles in the vault (use these for wikilinks): ${titlesList || '(none)'}
Existing tags in the vault: ${tagsList || '(none)'}

Important: If the transcript is not in English, write the summary in the same language as the transcript. Keep suggestedTags and suggestedLinks in English when they are note/tag names.

Respond with a JSON object only, no markdown:
{
  "summary": "1-3 sentence summary of the entry",
  "suggestedTags": ["tag1", "tag2"],
  "suggestedLinks": ["Note Title 1", "Note Title 2"]
}
- suggestedTags: pick from existing vault tags when relevant, or suggest new ones (lowercase, no spaces).
- suggestedLinks: note titles that are clearly related to this entry. Use exact titles from the list when possible.`;

      const completion = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
      });
      const raw = completion.choices[0]?.message?.content ?? '{}';
      const parsed = JSON.parse(raw) as {
        summary?: string;
        suggestedTags?: string[];
        suggestedLinks?: string[];
      };
      return {
        summary: parsed.summary ?? '',
        suggestedTags: Array.isArray(parsed.suggestedTags) ? parsed.suggestedTags : [],
        suggestedLinks: Array.isArray(parsed.suggestedLinks) ? parsed.suggestedLinks : [],
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return { error: message };
    }
  }
);

ipcMain.handle(
  'ai:extract-sections',
  async (
    _event,
    { apiKey, transcript, sectionNames }: { apiKey: string; transcript: string; sectionNames: string[] }
  ): Promise<Record<string, string> | { error: string }> => {
    if (!apiKey) return { error: 'OpenAI API key is required' };
    if (!transcript.trim() || sectionNames.length === 0) return {};
    try {
      const OpenAI = (await import('openai')).default;
      const openai = new OpenAI({ apiKey });
      const namesList = sectionNames.map((n) => `"${n}"`).join(', ');
      const prompt = `You are splitting a voice journal transcript into sections.

Transcript:
"""
${transcript.slice(0, 6000)}
"""

Section names (use these exact keys in your JSON): ${namesList}

Important: Write each section's text in the same language as the transcript (e.g. if the transcript is in Indonesian, write the section content in Indonesian).

Respond with a JSON object only, no markdown. Keys are the exact section names, values are the text that belongs in that section. If nothing in the transcript fits a section, use empty string "" for that key.
Example: { "Highlights Hari Ini": "Today I...", "Insight": "I learned...", "Pikiran Random": "..." }`;

      const completion = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
      });
      const raw = completion.choices[0]?.message?.content ?? '{}';
      const parsed = JSON.parse(raw) as Record<string, string>;
      const result: Record<string, string> = {};
      for (const name of sectionNames) {
        result[name] = typeof parsed[name] === 'string' ? parsed[name] : '';
      }
      return result;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return { error: message };
    }
  }
);

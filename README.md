# Dianote

**Smart note-taking: capture voice journaling, summarize, tag, and link to your Obsidian vault.**

A Mac menu bar app that lets you:

1. **Record** – Capture daily journaling from your microphone (click the menu bar icon to open).
2. **Transcribe** – Speech-to-text via OpenAI Whisper.
3. **Summarize & suggest** – GPT summarizes your entry and suggests **tags** and **[[wikilinks]]** from your existing Obsidian notes.
4. **Save to vault** – Save the note (with transcript, summary, tags, and related links) into your Obsidian vault.

## Requirements

- **macOS** (menu bar / tray)
- **Node.js** 18+
- **Obsidian** vault (any folder with markdown files)
- **OpenAI API key** (for Whisper and GPT-4o-mini)

## Quick start

```bash
npm install
npm run dev
```

On first run, click the **Dianote** icon in your Mac menu bar (top right) to open the app.

## How to use

### 1. Configure Settings (first time)

Open the **Settings** tab and set:

| Setting | What to do |
|--------|------------|
| **Obsidian vault folder** | Choose the folder where your Obsidian `.md` notes live (e.g. `~/Documents/MyVault` or `~/Obsidian/MyVault`). |
| **Journal template (from vault)** | Optional. Pick a template file inside your vault (e.g. `Templates/Daily Journal.md`). The app will use its headings and placeholders to fill your note. |
| **Journal / recording language** | Choose **Auto** to detect from speech, or pick a language (English, Indonesian, Spanish, etc.) for transcription and summaries. |
| **OpenAI API key** | Paste your OpenAI API key (used for Whisper and GPT). |

Click **Save settings**. Your choices are stored locally (e.g. `~/Library/Application Support/dianote/config.json`).

### 2. Record a journal entry

1. Go to the **Record** tab.
2. If you use a template with sections (e.g. `## Highlights`, `## Gratitude`), the app shows **“What to say when recording”** – say each section in order so the app can fill them.
3. Click **Start journal** and speak. You’ll see a timer and live words as you record.
4. Click **Stop** when you’re done.

### 3. Review and save

1. After transcribing and summarizing, you’ll see the **transcript**, **summary**, and suggested **tags** and **Related links**.
2. Edit the summary if you want.
3. Adjust tags and related links (add/remove from your vault).
4. Click **Save to Obsidian vault**.

Notes are saved in your vault root as **`Journal YYYY-MM-DD HH-MM.md`** (e.g. `Journal 2026-02-01 14-30.md`), with frontmatter (`date`, `tags`) and a **Related** section of `[[Note Title]]` links. If you set a template, the app fills its placeholders and sections from your recording.

### Template placeholders

In your vault template you can use:

- `{{date}}`, `{{time}}`, `{{title}}` – date, time, note title  
- `{{summary}}`, `{{transcript}}`, `{{tags}}`, `{{links}}` – generated content  
- `{{content}}` – combined summary, transcript, and related links  
- `{{section:Section Name}}` – content for a section (use the exact heading text)  
- Or use `##` / `###` headings; the app will fill the content under each heading from your transcript.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Build app and run Electron (menu bar). |
| `npm run build` | Build production app (DMG/ZIP). |

## Tray icon

The app uses a built-in document/note icon. To regenerate the tray icons (22×22 and Retina):

```bash
node scripts/create-tray-icon.js
```

Then run `npm run dev` again. Icons are written to `public/` and copied to `dist/` on build.

## Privacy

- Audio is sent to **OpenAI** (Whisper + GPT) for transcription and summarization.
- Vault path, template path, language, and API key are stored locally in Electron `userData` (e.g. `~/Library/Application Support/dianote/config.json`).
- No data is sent anywhere except to OpenAI when you record and process an entry.

## License

MIT

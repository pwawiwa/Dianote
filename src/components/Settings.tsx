import { useState, useEffect } from 'react';

const JOURNAL_LANGUAGES: { value: string; label: string }[] = [
  { value: '', label: 'Auto (detect from speech)' },
  { value: 'en', label: 'English' },
  { value: 'id', label: 'Indonesian' },
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'ja', label: 'Japanese' },
  { value: 'zh', label: 'Chinese' },
];

type Props = {
  vaultPath: string | null;
  apiKey: string;
  templatePath: string | null;
  languageCode: string;
  onVaultPathChange: (path: string | null) => void;
  onApiKeyChange: (key: string) => void;
  onTemplatePathChange: (path: string | null) => void;
  onLanguageCodeChange: (code: string) => void;
  onConfigSaved: () => void;
};

export function Settings({
  vaultPath,
  apiKey,
  templatePath,
  languageCode,
  onVaultPathChange,
  onApiKeyChange,
  onTemplatePathChange,
  onLanguageCodeChange,
  onConfigSaved,
}: Props) {
  const [vault, setVault] = useState(vaultPath ?? '');
  const [key, setKey] = useState(apiKey);
  const [template, setTemplate] = useState(templatePath ?? '');
  const [language, setLanguage] = useState(languageCode ?? '');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setVault(vaultPath ?? '');
    setKey(apiKey);
    setTemplate(templatePath ?? '');
    setLanguage(languageCode ?? '');
  }, [vaultPath, apiKey, templatePath, languageCode]);

  const handleSelectVault = async () => {
    if (!window.electronAPI) return;
    const path = await window.electronAPI.vaultSelectFolder();
    if (path) {
      setVault(path);
      onVaultPathChange(path);
    }
  };

  const handleSelectTemplate = async () => {
    if (!window.electronAPI || !vault) return;
    const relativePath = await window.electronAPI.vaultSelectTemplate(vault);
    if (relativePath) {
      setTemplate(relativePath);
      onTemplatePathChange(relativePath);
    }
  };

  const handleSave = async () => {
    if (!window.electronAPI) return;
    await window.electronAPI.configSet({
      vaultPath: vault || undefined,
      openaiApiKey: key || undefined,
      templatePath: template || undefined,
      languageCode: language || undefined,
    });
    onVaultPathChange(vault || null);
    onApiKeyChange(key);
    onTemplatePathChange(template || null);
    onLanguageCodeChange(language || '');
    onConfigSaved();
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <section className="settings card">
      <h2 className="card-title">Settings</h2>
      <label className="label">
        <span>Obsidian vault folder (where your .md notes are stored)</span>
        <div className="input-row">
          <input
            type="text"
            className="input"
            value={vault}
            onChange={(e) => setVault(e.target.value)}
            placeholder="e.g. /Users/you/Documents/MyVault or ~/Obsidian/MyVault"
          />
          <button type="button" className="btn btn-secondary" onClick={handleSelectVault}>
            Browse
          </button>
        </div>
        <p className="label-hint">Direct path to the folder that contains your Obsidian notes.</p>
      </label>
      <label className="label">
        <span>Journal template (from vault)</span>
        <div className="input-row">
          <input
            type="text"
            className="input"
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            placeholder="e.g. Templates/Daily Journal.md"
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleSelectTemplate}
            disabled={!vault}
            title={!vault ? 'Set vault first' : 'Pick a .md file in your vault'}
          >
            Browse
          </button>
        </div>
        <p className="label-hint">Placeholders: &#123;&#123;date&#125;&#125;, &#123;&#123;time&#125;&#125;, &#123;&#123;title&#125;&#125;, &#123;&#123;summary&#125;&#125;, &#123;&#123;transcript&#125;&#125;, &#123;&#123;tags&#125;&#125;, &#123;&#123;links&#125;&#125;, &#123;&#123;content&#125;&#125;. For sections: &#123;&#123;section:Section Name&#125;&#125; (use exact heading text).</p>
      </label>
      <label className="label">
        <span>Journal / recording language</span>
        <select
          className="input"
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          aria-label="Journal and recording language"
        >
          {JOURNAL_LANGUAGES.map(({ value, label }) => (
            <option key={value || 'auto'} value={value}>
              {label}
            </option>
          ))}
        </select>
        <p className="label-hint">Transcription and summaries use this language. Auto lets Whisper detect from your speech.</p>
      </label>
      <label className="label">
        <span>OpenAI API key</span>
        <input
          type="password"
          className="input"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="sk-…"
        />
      </label>
      <button type="button" className="btn btn-primary" onClick={handleSave}>
        {saved ? 'Saved' : 'Save settings'}
      </button>
    </section>
  );
}

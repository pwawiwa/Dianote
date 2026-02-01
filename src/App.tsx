import { useState, useEffect, useCallback } from 'react';
import { Settings } from './components/Settings';
import { RecordButton } from './components/RecordButton';
import { Transcript } from './components/Transcript';
import { SummaryAndLinks } from './components/SummaryAndLinks';
import { RecordingGuide } from './components/RecordingGuide';
import { extractSectionNamesFromTemplate, extractSectionPlaceholdersFromTemplate, fillTemplateByHeadings } from './utils/templateSections';
import type { VaultNote } from './types';

type Step = 'idle' | 'recording' | 'transcribing' | 'summarizing' | 'ready' | 'saved';
type Tab = 'record' | 'settings';

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('record');
  const [vaultPath, setVaultPath] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [templatePath, setTemplatePath] = useState<string | null>(null);
  const [languageCode, setLanguageCode] = useState<string>('');
  const [vaultNotes, setVaultNotes] = useState<VaultNote[]>([]);
  const [vaultTags, setVaultTags] = useState<string[]>([]);
  const [transcript, setTranscript] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [summary, setSummary] = useState('');
  const [suggestedTags, setSuggestedTags] = useState<string[]>([]);
  const [suggestedLinks, setSuggestedLinks] = useState<string[]>([]);
  const [step, setStep] = useState<Step>('idle');
  const [error, setError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'ok' | 'err'>('idle');
  const [loadedTemplate, setLoadedTemplate] = useState<string | null>(null);
  const [templateLoadError, setTemplateLoadError] = useState<string | null>(null);
  const [templateSectionNames, setTemplateSectionNames] = useState<string[]>([]);

  const loadConfig = useCallback(async () => {
    if (!window.electronAPI) return;
    const config = await window.electronAPI.configGet();
    if (config.vaultPath) setVaultPath(config.vaultPath);
    if (config.openaiApiKey) setApiKey(config.openaiApiKey);
    if (config.templatePath) setTemplatePath(config.templatePath);
    if (config.languageCode !== undefined) setLanguageCode(config.languageCode ?? '');
  }, []);

  const loadVaultIndex = useCallback(async () => {
    if (!window.electronAPI || !vaultPath) return;
    const { notes, tags } = await window.electronAPI.vaultIndex(vaultPath);
    setVaultNotes(notes);
    setVaultTags(tags);
  }, [vaultPath]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  useEffect(() => {
    if (vaultPath) loadVaultIndex();
  }, [vaultPath, loadVaultIndex]);

  const handleRecordingComplete = async (audioBase64: string) => {
    setLiveTranscript('');
    if (!window.electronAPI || !apiKey) {
      setError('Set your OpenAI API key in the Settings tab.');
      setStep('idle');
      return;
    }
    setStep('transcribing');
    setError(null);
    const result = await window.electronAPI.transcribe(apiKey, audioBase64, languageCode || undefined);
    if ('error' in result) {
      setError(result.error);
      setStep('idle');
      return;
    }
    setTranscript(result.text ?? '');
    setStep('summarizing');
    const noteTitles = [...new Set(vaultNotes.map((n) => n.title))];
    const suggest = await window.electronAPI.summarizeAndSuggest({
      apiKey,
      transcript: result.text ?? '',
      noteTitles,
      vaultTags,
    });
    if ('error' in suggest) {
      setError(suggest.error);
      setSummary('');
      setSuggestedTags([]);
      setSuggestedLinks([]);
    } else {
      setSummary(suggest.summary);
      setSuggestedTags(suggest.suggestedTags);
      setSuggestedLinks(suggest.suggestedLinks);
    }
    setStep('ready');
  };

  useEffect(() => {
    if (!window.electronAPI || !vaultPath || activeTab !== 'record') return;
    setLoadedTemplate(null);
    setTemplateLoadError(null);
    setTemplateSectionNames([]);
    const path = templatePath?.trim();
    if (!path) return;
    window.electronAPI.vaultReadNote(vaultPath, path).then((content) => {
      const raw = typeof content === 'string' ? content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim() : '';
      if (raw.length > 0) {
        setLoadedTemplate(raw);
        setTemplateSectionNames(extractSectionNamesFromTemplate(raw));
      } else {
        setLoadedTemplate(null);
        setTemplateLoadError(`Template not found or empty: ${path}`);
        setTemplateSectionNames([]);
      }
    }).catch(() => {
      setTemplateLoadError(`Could not load template: ${path}`);
      setTemplateSectionNames([]);
    });
  }, [activeTab, vaultPath, templatePath]);

  const handleSave = async (finalTags: string[], finalLinks: string[]) => {
    if (!window.electronAPI || !vaultPath) {
      setError('Set your Obsidian vault path in the Settings tab.');
      return;
    }
    setSaveStatus('saving');
    setError(null);
    const date = new Date();
    const dateStr = date.toISOString().slice(0, 10);
    const timeStr = date.toTimeString().slice(0, 5);
    const timeStrFile = timeStr.replace(':', '-');
    const fileName = `Journal ${dateStr} ${timeStrFile}.md`;
    const relativePath = fileName;
    const title = fileName.replace('.md', '');
    const linksBlock = finalLinks.length > 0
      ? finalLinks.map((t) => `- [[${t}]]`).join('\n')
      : '';

    const tagsYaml = finalTags.length > 0 ? `\n  - ${finalTags.join('\n  - ')}` : '';
    const contentBlock = `## Summary\n${summary}\n\n## Transcript\n${transcript}${linksBlock ? `\n\n## Related\n${linksBlock}` : ''}`;
    const defaultBody = buildDefaultContent(title, date, finalTags, summary, transcript, linksBlock);

    const rawTemplate = loadedTemplate ?? (templatePath && templatePath.trim()
      ? (await window.electronAPI.vaultReadNote(vaultPath, templatePath.trim())) || null
      : null);
    const raw = typeof rawTemplate === 'string'
      ? rawTemplate.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
      : '';

    const sectionNamesFromHeadings = raw.length > 0 ? extractSectionNamesFromTemplate(raw) : [];
    const sectionNamesFromPlaceholders = raw.length > 0 ? extractSectionPlaceholdersFromTemplate(raw) : [];
    const sectionNamesToExtract = sectionNamesFromPlaceholders.length > 0
      ? sectionNamesFromPlaceholders
      : sectionNamesFromHeadings;

    let sectionContent: Record<string, string> = {};
    if (sectionNamesToExtract.length > 0 && apiKey && transcript.trim()) {
      const extracted = await window.electronAPI.extractSections({
        apiKey,
        transcript,
        sectionNames: sectionNamesToExtract,
      });
      if (extracted && !('error' in extracted)) {
        sectionContent = extracted;
      }
    }

    const fillTemplate = (text: string, sections: Record<string, string>): string => {
      let out = text
        .replace(/\{\{\s*date(?::[^}]*)?\s*\}\}/gi, dateStr)
        .replace(/\{\{\s*time(?::[^}]*)?\s*\}\}/gi, timeStr)
        .replace(/\{\{\s*title\s*\}\}/gi, title)
        .replace(/\{\{\s*summary\s*\}\}/gi, summary)
        .replace(/\{\{\s*transcript\s*\}\}/gi, transcript)
        .replace(/\{\{\s*tags\s*\}\}/gi, tagsYaml)
        .replace(/\{\{\s*links\s*\}\}/gi, linksBlock)
        .replace(/\{\{\s*content\s*\}\}/gi, contentBlock);
      const sectionRegex = /\{\{\s*section\s*:\s*([^}]+)\s*\}\}/gi;
      out = out.replace(sectionRegex, (_, name) => sections[name.trim()] ?? '');
      return out;
    };

    const journalBlock = `\n\n---\n\n## Summary\n${summary}\n\n## Transcript\n${transcript}${linksBlock ? `\n\n## Related\n${linksBlock}` : ''}`;
    let content: string;
    if (raw.length > 0) {
      let toFill = raw;
      if (sectionNamesFromHeadings.length > 0 && Object.keys(sectionContent).length > 0) {
        toFill = fillTemplateByHeadings(toFill, sectionContent);
      }
      const filled = fillTemplate(toFill, sectionContent);
      const base = filled.trim().length > 0 ? filled : '';
      content = base ? base + journalBlock : defaultBody;
    } else {
      content = defaultBody;
    }

    try {
      await window.electronAPI.vaultSaveNote(vaultPath, relativePath, content);
      setSaveStatus('ok');
      setStep('saved');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaveStatus('err');
    }
  };

  function buildDefaultContent(
    title: string,
    date: Date,
    finalTags: string[],
    summary: string,
    transcript: string,
    linksBlock: string
  ): string {
    const frontmatterTags = finalTags.length > 0 ? `\n  - ${finalTags.join('\n  - ')}` : '';
    const related = linksBlock ? `\n\n## Related\n${linksBlock}\n` : '';
    return `---
title: ${title}
date: ${date.toISOString()}
tags:${frontmatterTags}
---

## Summary
${summary}

## Transcript
${transcript}
${related}
`;
  }

  const handleReset = () => {
    setTranscript('');
    setLiveTranscript('');
    setSummary('');
    setSuggestedTags([]);
    setSuggestedLinks([]);
    setStep('idle');
    setError(null);
    setSaveStatus('idle');
    setLoadedTemplate(null);
    setTemplateLoadError(null);
    setTemplateSectionNames([]);
  };

  return (
    <div className="app">
      <header className="header">
        <h1 className="title">Dianote</h1>
        <p className="subtitle">Voice journal → Obsidian</p>
      </header>

      <nav className="tabs" role="tablist" aria-label="Main">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'record'}
          className={`tab ${activeTab === 'record' ? 'tab-active' : ''}`}
          onClick={() => setActiveTab('record')}
        >
          Record
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'settings'}
          className={`tab ${activeTab === 'settings' ? 'tab-active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          Settings
        </button>
      </nav>

      {activeTab === 'record' && (
        <div className="tab-panel" role="tabpanel">
          {(step === 'idle' || step === 'recording') && templateSectionNames.length > 0 && (
            <RecordingGuide sectionNames={templateSectionNames} />
          )}

          {error && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}

          {(step === 'idle' || step === 'recording') && (
            <RecordButton
              languageCode={languageCode}
              onComplete={handleRecordingComplete}
              onStart={() => setStep('recording')}
              onCancel={() => setStep('idle')}
              onError={(msg) => setError(msg)}
              onLiveTranscript={setLiveTranscript}
            />
          )}

          {(step === 'recording' || step === 'transcribing' || step === 'summarizing') && (
            <>
              <div className="status">
                {step === 'recording' && 'Recording…'}
                {step === 'transcribing' && 'Transcribing…'}
                {step === 'summarizing' && 'Summarizing & suggesting links…'}
              </div>
              {step === 'recording' && liveTranscript && (
                <div className="live-transcript card">
                  <h2 className="card-title">Live words</h2>
                  <div className="transcript-text live-transcript-text">{liveTranscript}</div>
                </div>
              )}
            </>
          )}

          {(step === 'ready' || step === 'saved') && (
            <>
              {templatePath?.trim() && (
                <p className="template-status">
                  {loadedTemplate
                    ? `Using template: ${templatePath}`
                    : templateLoadError
                      ? templateLoadError
                      : 'Loading template…'}
                </p>
              )}
              <Transcript text={transcript} />
              <SummaryAndLinks
                summary={summary}
                onSummaryChange={setSummary}
                suggestedTags={suggestedTags}
                suggestedLinks={suggestedLinks}
                vaultTags={vaultTags}
                vaultNoteTitles={[...new Set(vaultNotes.map((n) => n.title))]}
                onSave={handleSave}
                saveStatus={saveStatus}
              />
              <button type="button" className="btn btn-ghost" onClick={handleReset}>
                New entry
              </button>
            </>
          )}

          <footer className="footer footer-record">
            Record → transcribe → tag & link → save to vault.
          </footer>
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="tab-panel" role="tabpanel">
          <Settings
            vaultPath={vaultPath}
            apiKey={apiKey}
            templatePath={templatePath}
            languageCode={languageCode}
            onVaultPathChange={setVaultPath}
            onApiKeyChange={setApiKey}
            onTemplatePathChange={setTemplatePath}
            onLanguageCodeChange={setLanguageCode}
            onConfigSaved={loadConfig}
          />
          <footer className="footer">
            Vault path, template, and API key are stored locally.
          </footer>
        </div>
      )}
    </div>
  );
}

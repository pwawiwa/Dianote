import { useState } from 'react';

type Props = {
  summary: string;
  onSummaryChange: (summary: string) => void;
  suggestedTags: string[];
  suggestedLinks: string[];
  vaultTags: string[];
  vaultNoteTitles: string[];
  onSave: (tags: string[], links: string[]) => void;
  saveStatus: 'idle' | 'saving' | 'ok' | 'err';
};

export function SummaryAndLinks({
  summary,
  onSummaryChange,
  suggestedTags,
  suggestedLinks,
  vaultTags,
  vaultNoteTitles,
  onSave,
  saveStatus,
}: Props) {
  const [tags, setTags] = useState<string[]>(suggestedTags);
  const [links, setLinks] = useState<string[]>(suggestedLinks);
  const [tagInput, setTagInput] = useState('');
  const [linkInput, setLinkInput] = useState('');

  const addTag = (t: string) => {
    const trimmed = t.trim().toLowerCase().replace(/^#/, '');
    if (trimmed && !tags.includes(trimmed)) setTags([...tags, trimmed]);
  };

  const removeTag = (t: string) => setTags(tags.filter((x) => x !== t));

  const addLink = (title: string) => {
    const trimmed = title.trim();
    if (trimmed && !links.includes(trimmed)) setLinks([...links, trimmed]);
  };

  const removeLink = (title: string) => setLinks(links.filter((x) => x !== title));

  const filteredVaultTags = vaultTags.filter(
    (t) => !tags.includes(t) && t.toLowerCase().includes(tagInput.toLowerCase())
  );
  const filteredTitles = vaultNoteTitles.filter(
    (t) => !links.includes(t) && t.toLowerCase().includes(linkInput.toLowerCase())
  );

  return (
    <section className="card summary-links">
      <h2 className="card-title">Summary & links</h2>
      <label className="label">
        <span>Summary (editable)</span>
        <textarea
          className="input summary-textarea"
          value={summary}
          onChange={(e) => onSummaryChange(e.target.value)}
          placeholder="Edit the summary…"
          rows={4}
        />
      </label>

      <div className="field">
        <label className="label">Tags</label>
        <div className="chips">
          {tags.map((t) => (
            <span key={t} className="chip">
              #{t}
              <button type="button" className="chip-remove" onClick={() => removeTag(t)} aria-label={`Remove ${t}`}>
                ×
              </button>
            </span>
          ))}
        </div>
        <input
          type="text"
          className="input input-sm"
          value={tagInput}
          onChange={(e) => setTagInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addTag(tagInput);
              setTagInput('');
            }
          }}
          placeholder="Add tag…"
        />
        {tagInput && filteredVaultTags.length > 0 && (
          <ul className="suggest-list">
            {filteredVaultTags.slice(0, 5).map((t) => (
              <li key={t}>
                <button type="button" onClick={() => { addTag(t); setTagInput(''); }}>
                  #{t}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="field">
        <label className="label">Related links (Obsidian)</label>
        <div className="chips">
          {links.map((t) => (
            <span key={t} className="chip">
              [[{t}]]
              <button type="button" className="chip-remove" onClick={() => removeLink(t)} aria-label={`Remove ${t}`}>
                ×
              </button>
            </span>
          ))}
        </div>
        <input
          type="text"
          className="input input-sm"
          value={linkInput}
          onChange={(e) => setLinkInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addLink(linkInput);
              setLinkInput('');
            }
          }}
          placeholder="Add note title…"
        />
        {linkInput && filteredTitles.length > 0 && (
          <ul className="suggest-list">
            {filteredTitles.slice(0, 5).map((t) => (
              <li key={t}>
                <button type="button" onClick={() => { addLink(t); setLinkInput(''); }}>
                  {t}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <button
        type="button"
        className="btn btn-primary btn-save"
        disabled={saveStatus === 'saving'}
        onClick={() => onSave(tags, links)}
      >
        {saveStatus === 'saving' && 'Saving…'}
        {saveStatus === 'ok' && 'Saved to vault'}
        {saveStatus === 'idle' && 'Save to Obsidian vault'}
        {saveStatus === 'err' && 'Retry save'}
      </button>
    </section>
  );
}

type Props = {
  sectionNames: string[];
};

export function RecordingGuide({ sectionNames }: Props) {
  if (sectionNames.length === 0) return null;

  return (
    <div className="recording-guide card" role="status">
      <h2 className="card-title">What to say when recording</h2>
      <p className="recording-guide-intro">
        Your template has these sections. Say each part in order so we can fill your note:
      </p>
      <ol className="recording-guide-list">
        {sectionNames.map((name, i) => (
          <li key={i}>{name}</li>
        ))}
      </ol>
      <p className="recording-guide-hint">
        We fill the content under each <code>##</code> heading from your recording. No extra placeholders needed—just use <code>##</code> or <code>###</code> for each section title.
      </p>
    </div>
  );
}

type Props = { text: string };

export function Transcript({ text }: Props) {
  if (!text.trim()) return null;
  return (
    <section className="card">
      <h2 className="card-title">Transcript</h2>
      <div className="transcript-text">{text}</div>
    </section>
  );
}

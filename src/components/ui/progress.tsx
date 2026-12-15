export function Progress({ value, label, tone = "green" }: { value: number; label: string; tone?: "green" | "coral" | "lime" }) {
  const safe = Math.max(0, Math.min(100, value));
  return <div className={`progress progress-${tone}`} role="progressbar" aria-label={label} aria-valuenow={Math.round(safe)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${safe}%` }} /></div>;
}

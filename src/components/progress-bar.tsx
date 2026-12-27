/** Spent-versus-limit bar: green, amber from 80%, red at 100%. */
export function ProgressBar({ pct, label }: { pct: number; label?: string }) {
  const width = Math.max(0, Math.min(100, pct));
  const color = pct >= 100 ? "bg-red-600" : pct >= 80 ? "bg-amber-500" : "bg-green-600";
  return (
    <div role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}
      className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
      <div className={`h-full ${color}`} style={{ width: `${width}%` }} />
    </div>
  );
}

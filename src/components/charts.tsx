/** Small server-rendered charts: plain elements, no chart library to ship to the till. */

export function ShareBars({ rows }: { rows: { label: string; value: number; text: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3 text-sm">
      {rows.map((r, i) => (
        <li key={i}>
          <div className="mb-1 flex justify-between gap-3">
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="shrink-0 tabular-nums text-muted">{r.text}</span>
          </div>
          <div className="bar-track"><span className="bar-fill" style={{ width: `${(Math.max(0, r.value) / max) * 100}%`, animationDelay: `${i * 0.05}s` }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** Hours run left to right in both languages, the way a clock axis is read. */
export function HourColumns({ rows }: { rows: { hour: number; value: number; title: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="flex h-44 items-stretch gap-1 sm:gap-2" dir="ltr">
      {rows.map((r, i) => (
        <div key={r.hour} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1" title={r.title}>
          <div className="col-bar" style={{ height: `${(r.value / max) * 85}%`, minHeight: r.value ? 4 : 1, animationDelay: `${i * 0.03}s` }} />
          <span className="text-[10px] tabular-nums text-muted">{r.hour}</span>
        </div>
      ))}
    </div>
  );
}

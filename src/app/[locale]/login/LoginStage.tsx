/** The moving background of the door: light, a drifting grid, and the tools of the trade. */
const MARKS: { tone: string; path: React.ReactNode }[] = [
  { tone: "#38bdf8", path: <><path d="M10.5 20.5a5 5 0 0 1-7-7l10-10a5 5 0 0 1 7 7z" /><path d="M8.5 8.5l7 7" /></> },
  { tone: "#34d399", path: <path d="M7 3c0 6 10 12 10 18M17 3c0 6-10 12-10 18M8.5 6h7M9 18h6M10 9.5h4M10 14.5h4" /> },
  { tone: "#fbbf24", path: <path d="M4 11h16a8 8 0 0 1-16 0zM8 21h8M12 11l5-8 2.5 1.6-3.5 6.4" /> },
  { tone: "#f472b6", path: <path d="M7 3v6a5 5 0 0 0 10 0V3M12 14v2a4.5 4.5 0 0 0 9 0v-2M21 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" /> },
  { tone: "#a5b4fc", path: <path d="M8 3h8v3H8zM7 9a3 3 0 0 1 2-3h6a3 3 0 0 1 2 3v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2zM7 12h10M7 17h10" /> },
  { tone: "#5eead4", path: <><circle cx="12" cy="12" r="8" /><path d="M6.5 17.5l11-11" /></> },
];

export function LoginStage() {
  return (
    <div aria-hidden className="login-stage">
      <span className="login-glow g1" /><span className="login-glow g2" /><span className="login-glow g3" />
      <span className="login-grid" />
      {MARKS.map((m, i) => (
        <span key={i} className={`login-mark m${i}`} style={{ color: m.tone }}>
          <svg viewBox="0 0 24 24">{m.path}</svg>
        </span>
      ))}
      {Array.from({ length: 14 }, (_, i) => (
        <span key={i} className="login-dot" style={{ left: `${(i * 37 + 7) % 100}%`, animationDelay: `${-i * 1.3}s`, animationDuration: `${11 + (i % 5) * 2}s` }} />
      ))}
    </div>
  );
}

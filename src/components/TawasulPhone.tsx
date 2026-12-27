/**
 * The app's own mark: a modern handset, bezel and screen, and inside the screen the app itself —
 * «Pharma» written at the top of the page and the conversation under it. The same mark sits in the
 * navigation at 18px and in the app's own header at 56px, so the icon he sees in the menu is the
 * screen he lands on.
 */
export function TawasulPhone({ size = 56 }: { size?: number }) {
  const width = Math.round(size * 0.62);
  const pad = Math.max(2, Math.round(size * 0.05));
  const bar = Math.max(5, Math.round(size * 0.105));
  const bubble = Math.max(2, Math.round(size * 0.075));
  return (
    <span
      aria-hidden
      className="tw-phone"
      style={{ width, height: size, padding: pad, borderRadius: Math.round(size * 0.28) }}
    >
      <span className="tw-phone-screen" style={{ borderRadius: Math.round(size * 0.24), padding: Math.max(2, Math.round(size * 0.06)), gap: Math.max(2, Math.round(size * 0.05)) }}>
        <span className="tw-phone-bar" style={{ fontSize: bar, lineHeight: 1 }}>Pharma</span>
        <span className="tw-phone-bubble tw-phone-bubble-in" style={{ height: bubble, width: "66%" }} />
        <span className="tw-phone-bubble tw-phone-bubble-out" style={{ height: bubble, width: "48%" }} />
        <span className="tw-phone-bubble tw-phone-bubble-in" style={{ height: bubble, width: "56%" }} />
      </span>
    </span>
  );
}

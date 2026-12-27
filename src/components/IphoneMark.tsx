"use client";

import { useId } from "react";

/**
 * The app's mark, drawn rather than imported: a modern handset — a titanium rail with a specular
 * edge, a glass front with one soft light behind the upper third, the island, and inside the
 * screen the app itself with Pharma written at its top and the conversation under it. Original
 * vector work at every size, no third-party asset, no gloss, no rainbow: the device is the subject
 * and the only things that shine are the two edges a machined rail actually has.
 */
export function IphoneMark({ size = 44, label }: { size?: number; label?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const rail = `rail-${uid}`;
  const spec = `spec-${uid}`;
  const shade = `shade-${uid}`;
  const screen = `screen-${uid}`;
  const light = `light-${uid}`;
  const width = Math.round(size * 0.5);
  return (
    <svg width={width} height={size} viewBox="0 0 64 128" role="img" aria-label={label ?? "Pharma"} aria-hidden={label ? undefined : true}>
      <defs>
        {/* titanium: lit at the top left, falling to graphite at the bottom right */}
        <linearGradient id={rail} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0%" stopColor="#f2f5fb" />
          <stop offset="22%" stopColor="#c3ccdb" />
          <stop offset="48%" stopColor="#8b97ab" />
          <stop offset="70%" stopColor="#aab5c7" />
          <stop offset="100%" stopColor="#5d6879" />
        </linearGradient>
        {/* the 1px specular on the top-left edge */}
        <linearGradient id={spec} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity=".95" />
          <stop offset="45%" stopColor="#ffffff" stopOpacity=".18" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        {/* the darker hairline on the bottom-right edge */}
        <linearGradient id={shade} x1="1" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#2b3341" stopOpacity=".75" />
          <stop offset="45%" stopColor="#2b3341" stopOpacity=".12" />
          <stop offset="100%" stopColor="#2b3341" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={screen} x1="0" y1="0" x2="0.4" y2="1">
          
          <stop offset="0%" stopColor="#12213c" />
          <stop offset="55%" stopColor="#0a1527" />
          <stop offset="100%" stopColor="#060c17" />
        </linearGradient>
        <radialGradient id={light} cx="0.5" cy="0.18" r="0.75">
          <stop offset="0%" stopColor="#9dbcff" stopOpacity=".30" />
          <stop offset="60%" stopColor="#9dbcff" stopOpacity=".06" />
          <stop offset="100%" stopColor="#9dbcff" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* the machined rail */}
      <rect x="1" y="1" width="62" height="126" rx="18" fill={`url(#${rail})`} />
      <rect x="1" y="1" width="62" height="126" rx="18" fill="none" stroke={`url(#${spec})`} strokeWidth="1.1" />
      <rect x="1" y="1" width="62" height="126" rx="18" fill="none" stroke={`url(#${shade})`} strokeWidth="0.9" />
      {/* the side buttons standing proud of the rail */}
      <rect x="0" y="27" width="1.9" height="6.4" rx="0.95" fill="#aeb9ca" />
      <rect x="0" y="37.5" width="1.9" height="11" rx="0.95" fill="#9fabbd" />
      <rect x="0" y="52" width="1.9" height="11" rx="0.95" fill="#aeb9ca" />
      <rect x="62.1" y="41" width="1.9" height="17" rx="0.95" fill="#9fabbd" />

      {/* the glass front */}
      <rect x="4.2" y="4.2" width="55.6" height="119.6" rx="14.6" fill={`url(#${screen})`} />
      <rect x="4.2" y="4.2" width="55.6" height="119.6" rx="14.6" fill={`url(#${light})`} />
      <rect x="4.2" y="4.2" width="55.6" height="119.6" rx="14.6" fill="none" stroke="#000000" strokeOpacity=".55" strokeWidth="0.8" />

      {/* the island, pure black with one faint highlight along its top */}
      <rect x="22.6" y="10.2" width="18.8" height="6.6" rx="3.3" fill="#000000" />
      <rect x="24.4" y="10.9" width="15.2" height="1.1" rx="0.55" fill="#39456a" fillOpacity=".55" />
      <circle cx="37.9" cy="13.5" r="1.2" fill="#1b2740" />

      {/* the app inside the screen */}
      <text x="32" y="32.5" textAnchor="middle" fontSize="7.6" fontWeight="800" letterSpacing="0.15" fill="#f2f6ff" fontFamily="ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif">Pharma</text>
      <rect x="11" y="38.5" width="27" height="6.2" rx="3.1" fill="#7fa7ff" fillOpacity=".62" />
      <rect x="26" y="48.7" width="27" height="6.2" rx="3.1" fill="#5b8df6" />
      <rect x="11" y="58.9" width="21" height="6.2" rx="3.1" fill="#7fa7ff" fillOpacity=".38" />
      <rect x="26" y="69.1" width="18" height="6.2" rx="3.1" fill="#5b8df6" fillOpacity=".55" />

      {/* the composer, so the screen reads as a conversation rather than a list that stops */}
      <rect x="9" y="86" width="46" height="9" rx="4.5" fill="#ffffff" fillOpacity=".07" />
      <rect x="12" y="88.6" width="20" height="3.6" rx="1.8" fill="#ffffff" fillOpacity=".16" />
      <circle cx="49.5" cy="90.5" r="3.4" fill="#5b8df6" fillOpacity=".85" />

      {/* the home indicator, quiet */}
      <rect x="24.6" y="115.2" width="14.8" height="1.7" rx="0.85" fill="#ffffff" fillOpacity=".34" />
    </svg>
  );
}

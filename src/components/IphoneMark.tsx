"use client";

import { useId } from "react";

/**
 * The app's mark, drawn rather than imported: a modern handset — a machined rail, a glass front
 * with one restrained inner light, the island, and inside the screen the app itself with Pharma
 * written at its top and the conversation under it. It is original vector work at every size, it
 * carries no third-party asset, and it reads the same in day and night because a device is a
 * device: only the screen takes the theme's light.
 */
export function IphoneMark({ size = 40, label }: { size?: number; label?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const rail = `rail-${uid}`;
  const glass = `glass-${uid}`;
  const rim = `rim-${uid}`;
  const glow = `glow-${uid}`;
  const width = Math.round(size * 0.5);
  return (
    <svg width={width} height={size} viewBox="0 0 64 128" role="img" aria-label={label ?? "Pharma"} aria-hidden={label ? undefined : true}>
      <defs>
        <linearGradient id={rail} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f4f7ff" />
          <stop offset="18%" stopColor="#b9c4d8" />
          <stop offset="42%" stopColor="#7f8da6" />
          <stop offset="62%" stopColor="#c9d4e6" />
          <stop offset="100%" stopColor="#6d7a92" />
        </linearGradient>
        <linearGradient id={glass} x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#0d1b33" />
          <stop offset="45%" stopColor="#0a1527" />
          <stop offset="100%" stopColor="#050b16" />
        </linearGradient>
        <linearGradient id={rim} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity=".85" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity=".15" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity=".55" />
        </linearGradient>
        <radialGradient id={glow} cx="0.5" cy="0.12" r="0.7">
          <stop offset="0%" stopColor="#8fb4ff" stopOpacity=".28" />
          <stop offset="100%" stopColor="#8fb4ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* the machined rail, with the buttons standing proud of it */}
      <rect x="1.2" y="1.2" width="61.6" height="125.6" rx="17.5" fill={`url(#${rail})`} />
      <rect x="1.2" y="1.2" width="61.6" height="125.6" rx="17.5" fill="none" stroke={`url(#${rim})`} strokeWidth="1" />
      <rect x="0.2" y="26" width="1.8" height="7" rx="0.9" fill="#9aa7bd" />
      <rect x="0.2" y="37" width="1.8" height="12" rx="0.9" fill="#9aa7bd" />
      <rect x="0.2" y="52" width="1.8" height="12" rx="0.9" fill="#9aa7bd" />
      <rect x="62" y="40" width="1.8" height="18" rx="0.9" fill="#9aa7bd" />
      {/* the glass front */}
      <rect x="4.4" y="4.4" width="55.2" height="119.2" rx="14.4" fill={`url(#${glass})`} />
      <rect x="4.4" y="4.4" width="55.2" height="119.2" rx="14.4" fill={`url(#${glow})`} />
      {/* the island */}
      <rect x="23.2" y="10.6" width="17.6" height="6.2" rx="3.1" fill="#04070d" />
      <circle cx="37.4" cy="13.7" r="1.15" fill="#16233a" />
      {/* the app inside the screen: Pharma at the top, the conversation under it */}
      <text x="32" y="33" textAnchor="middle" fontSize="7.4" fontWeight="800" letterSpacing="0.2" fill="#eaf1ff" fontFamily="ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif">Pharma</text>
      <rect x="11.5" y="39.5" width="26" height="6" rx="3" fill="#7fa7ff" opacity=".55" />
      <rect x="26.5" y="49.5" width="26" height="6" rx="3" fill="#5b8df6" />
      <rect x="11.5" y="59.5" width="20" height="6" rx="3" fill="#7fa7ff" opacity=".35" />
      {/* the home indicator, quiet */}
      <rect x="25" y="115.5" width="14" height="1.6" rx="0.8" fill="#ffffff" opacity=".38" />
    </svg>
  );
}

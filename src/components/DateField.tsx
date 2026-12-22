"use client";

import { useState } from "react";
import { fmtDate } from "@/lib/dates";

/**
 * A date the shop reads one way. The native picker still does the choosing, but the
 * text on the screen comes from the same formatter as every other date, so a screen
 * can never show two orders for the same day.
 */
export function DateField({
  name, defaultValue, label, locale,
}: {
  name: string;
  defaultValue: string;
  label: string;
  locale: "ar" | "en";
}) {
  const [value, setValue] = useState(defaultValue);
  return (
    <div>
      <label className="label" htmlFor={`${name}-date`}>{label}</label>
      <div className="relative">
        <span className="input flex items-center justify-between gap-2 tabular-nums" data-testid={`date-display-${name}`}>
          <span>{fmtDate(value)}</span>
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-muted" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 11h18" />
          </svg>
        </span>
        <input
          id={`${name}-date`}
          type="date"
          name={name}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label={label}
          data-testid={`date-input-${name}`}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
      <span className="sr-only">{locale}</span>
    </div>
  );
}

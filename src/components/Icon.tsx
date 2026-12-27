const PATHS: Record<string, string> = {
  today: "M3 12h4l2 6 4-14 2 8h4",
  pos: "M4 7h16v10H4z M4 11h16 M8 7V5h8v2",
  sales: "M6 3h9l3 3v15H6z M9 8h6 M9 12h6 M9 16h4",
  returns: "M9 14l-4-4 4-4 M5 10h9a5 5 0 010 10H9",
  products: "M4 8l8-4 8 4-8 4-8-4z M4 8v8l8 4 8-4V8",
  stock: "M4 6h16v4H4z M6 10v8h12v-8 M10 14h4",
  shifts: "M12 7v5l3 2 M12 3a9 9 0 100 18 9 9 0 000-18z",
  reports: "M5 19V9 M12 19V5 M19 19v-7",
  messages: "M7.4 2.6h9.2a2.4 2.4 0 012.4 2.4v14a2.4 2.4 0 01-2.4 2.4H7.4A2.4 2.4 0 015 19V5a2.4 2.4 0 012.4-2.4z M8.2 6.1h7.6 M8.2 9.6h4.6 M8.2 12.6h6.2 M8.2 15.6h3.2",
  users: "M8 11a3 3 0 100-6 3 3 0 000 6z M2 19c0-3 3-4 6-4s6 1 6 4 M17 11a2.5 2.5 0 100-5 2.5 2.5 0 000 5z M16 15c3 0 6 1 6 4",
  audit: "M4 5h16v14H4z M8 9h8 M8 13h8 M8 17h5",
  signout: "M15 12H3 M7 8l-4 4 4 4 M11 4h8v16h-8",
  wifi_off: "M2 2l20 20 M8.5 15.5a5 5 0 017 0 M5 12a10 10 0 014-2.5 M12 19h.01",
  wifi: "M2 8.5a15 15 0 0120 0 M5.5 12a10 10 0 0113 0 M8.5 15.5a5 5 0 017 0 M12 19h.01",
  availability: "M12 21s7-5.5 7-11a7 7 0 10-14 0c0 5.500 7 11 7 11z M9.5 10l2 2 3.5-4",
  transfers: "M4 8h14 M14 4l4 4-4 4 M20 16H6 M10 12l-4 4 4 4",
  purchases: "M3 4h2l2.500 11h10.5l2-8H6.5 M9 20h.01 M17 20h.01",
  integrations: "M9 3v5 M15 3v5 M6 8h12v3a6 6 0 01-12 0z M12 17v4",
  labels: "M3 12l9-9h8v8l-9 9z M16 8h.01",
  customers: "M12 12a4 4 0 100-8 4 4 0 000 8z M4 21c0-4 4-6 8-6s8 2 8 6",
  more: "M5 12h.01 M12 12h.01 M19 12h.01",
  // Sliders, not a cog: this screen sets the shop's own switches, and a cog reads as "advanced".
  settings: "M4 7h9 M17 7h3 M4 17h4 M12 17h8 M15 4.5v5 M8 14.5v5",
  print: "M7 8V4h10v4 M7 16H5V9h14v7h-2 M7 13h10v7H7z",
  plus: "M12 5v14 M5 12h14",
  check: "M4 12l5 5L20 6",
  cash: "M3 7h18v10H3z M12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5 M6 10h.01 M18 14h.01",
  card: "M3 6h18v12H3z M3 10h18 M6.5 15h3",
  wallet: "M4 7h14a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2h11 M17 13h.01",
  transfer: "M4 8h13 M13 4l4 4-4 4 M20 16H7 M11 12l-4 4 4 4",
  chevron: "M15 6l-6 6 6 6",
  // Add is a crescent: the shop asked for the plus to go everywhere it means "add".
  crescent: "M20.5 14.2A8.6 8.6 0 1 1 9.8 3.5a6.9 6.9 0 0 0 10.7 10.7Z",
};

export function Icon({ name, className = "h-4 w-4" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={PATHS[name] ?? PATHS.today} />
    </svg>
  );
}

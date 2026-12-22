const PATHS: Record<string, string> = {
  today: "M3 12h4l2 6 4-14 2 8h4",
  pos: "M4 7h16v10H4z M4 11h16 M8 7V5h8v2",
  sales: "M6 3h9l3 3v15H6z M9 8h6 M9 12h6 M9 16h4",
  returns: "M9 14l-4-4 4-4 M5 10h9a5 5 0 010 10H9",
  products: "M4 8l8-4 8 4-8 4-8-4z M4 8v8l8 4 8-4V8",
  catalog: "M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h5",
  stock: "M4 6h16v4H4z M6 10v8h12v-8 M10 14h4",
  purchases: "M4 5h16v15H4z M8 5V3h8v2 M8 10h8 M8 14h5",
  transfers: "M4 8h15l-3-3 M20 16H5l3 3 M19 8l-3-3 M5 16l3 3",
  shifts: "M12 7v5l3 2 M12 3a9 9 0 100 18 9 9 0 000-18z",
  reports: "M5 19V9 M12 19V5 M19 19v-7",
  users: "M8 11a3 3 0 100-6 3 3 0 000 6z M2 19c0-3 3-4 6-4s6 1 6 4 M17 11a2.5 2.5 0 100-5 2.5 2.5 0 000 5z M16 15c3 0 6 1 6 4",
  audit: "M4 5h16v14H4z M8 9h8 M8 13h8 M8 17h5",
  signout: "M15 12H3 M7 8l-4 4 4 4 M11 4h8v16h-8",
  wifi_off: "M2 2l20 20 M8.5 15.5a5 5 0 017 0 M5 12a10 10 0 014-2.5 M12 19h.01",
  wifi: "M2 8.5a15 15 0 0120 0 M5.5 12a10 10 0 0113 0 M8.5 15.5a5 5 0 017 0 M12 19h.01",
  print: "M7 8V4h10v4 M7 16H5V9h14v7h-2 M7 13h10v7H7z",
  plus: "M12 5v14 M5 12h14",
  sun: "M12 3v2 M12 19v2 M4.22 4.22l1.42 1.42 M18.36 18.36l1.42 1.42 M3 12h2 M19 12h2 M4.22 19.78l1.42-1.42 M18.36 5.64l1.42-1.42 M12 7a5 5 0 100 10 5 5 0 000-10z",
  moon: "M20.5 14.5A8.5 8.5 0 019.5 3.5a8.5 8.5 0 1011 11z",
  menu: "M4 7h16 M4 12h16 M4 17h16",
  close: "M6 6l12 12 M18 6L6 18",
  branch: "M6 3v12 M18 9V3 M6 15a3 3 0 100 6 3 3 0 000-6z M18 9a3 3 0 100 6 3 3 0 000-6z M6 9h9a3 3 0 013 3",
  check: "M4 12l5 5L20 6",
  help: "M9.1 9a3 3 0 015.8 1c0 2-3 3-3 3 M12 17h.01",
};

export function Icon({ name, className = "h-4 w-4" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={PATHS[name] ?? PATHS.help} />
    </svg>
  );
}

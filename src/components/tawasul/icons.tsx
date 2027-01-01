const PATHS = {
  back: "M15 6l-6 6 6 6", close: "M6 6l12 12M18 6 6 18", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm9 16-4-4",
  compose: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4", send: "m21 3-9 18-3-7-7-3zM21 3 9 14",
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  clip: "m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.3 3.3 0 0 1 4.7 4.7L9.5 17a1.7 1.7 0 0 1-2.4-2.4L15 7",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01",
  box: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8", horn: "M4 10v4h4l9 5V5l-9 5zM20 9v6M8 14l1.5 6H12",
  smile: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 14c1 1.5 2.4 2 4 2s3-.5 4-2M9 9.5h.01M15 9.5h.01",
  reply: "M10 8V4l-7 7 7 7v-4c5 0 8 1.5 11 5 0-7-4-11-11-11z", forward: "M14 8V4l7 7-7 7v-4c-5 0-8 1.5-11 5 0-7 4-11 11-11z",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1", star: "m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6-5.4-2.9-5.4 2.9 1.1-6L3.2 9.4l6.1-.8z",
  trash: "M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13M10 11v5M14 11v5", info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01",
  pin: "M9 4h6l-1 6 3 3H7l3-3zM12 13v7", mute: "M4 9v6h4l5 4V5L8 9zM17 10l4 4M21 10l-4 4",
  archive: "M3 5h18v4H3zM5 9v10h14V9M10 13h4", down: "m6 9 6 6 6-6", dots: "M12 5h.01M12 12h.01M12 19h.01",
  play: "M8 5v14l11-7z", pause: "M8 5v14M16 5v14",
  group: "M9 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 19c0-2.6 2.7-4 6-4s6 1.4 6 4M17 7.6a2.4 2.4 0 1 0 0 4.8M15.4 15.4c2.6.3 4.6 1.5 4.6 3.6",
} as const;

export function I({ name, fill }: { name: keyof typeof PATHS; fill?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={fill ? "tw-i tw-i-fill" : "tw-i"}><path d={PATHS[name]} /></svg>
  );
}

export function Ticks({ state }: { state: "sent" | "some" | "read" }) {
  return (
    <svg viewBox="0 0 20 12" aria-hidden className={`tw-ticks${state === "read" ? " tw-ticks-read" : ""}`}>
      <path d={state === "sent" ? "M5 6.5 8.5 10 15 2.5" : "M1.5 6.5 5 10 11.5 2.5M9 9l1 1 6.5-7.5"} />
    </svg>
  );
}

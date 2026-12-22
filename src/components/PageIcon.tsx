"use client";

import { usePathname } from "next/navigation";
import { Icon } from "./Icon";

/** The same icon the menu uses, beside the page title. */
export function PageIcon() {
  const section = usePathname().split("/")[2] ?? "today";
  return (
    <span className="page-icon" aria-hidden>
      <Icon name={section} className="h-5 w-5" />
    </span>
  );
}

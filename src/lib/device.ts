"use client";

import { orgKey } from "@/lib/tenant-storage";

const KEY = "pharma-device-id";

/** A stable id for this browser/cashier, created once and kept locally. */
export function deviceId(): string {
  if (typeof window === "undefined") return "server";
  let id = window.localStorage.getItem(orgKey(KEY));
  if (!id) {
    id = `dev-${crypto.randomUUID()}`;
    window.localStorage.setItem(orgKey(KEY), id);
  }
  return id;
}

"use client";

/**
 * A person's mark in the chat.
 *
 * A conversation is with a person, and the shop should recognise who at a glance: the owner, the
 * cashier, the pharmacist, the branch manager and the storekeeper each carry their own mark, drawn
 * in the same square. When someone has put a photo on their account the photo takes the square
 * instead, cropped and rounded so it sits in the same rhythm as every other row.
 */

export type Role = "owner" | "manager" | "cashier" | "pharmacist" | "storekeeper" | string;

export function roleLabel(role: string, ar: boolean): string {
  switch (role) {
    case "owner": return ar ? "المالك" : "Owner";
    case "manager": return ar ? "مدير الفرع" : "Branch manager";
    case "cashier": return ar ? "الكاشير" : "Cashier";
    case "pharmacist": return ar ? "الصيدلي" : "Pharmacist";
    case "storekeeper": return ar ? "أمين المخزن" : "Storekeeper";
    case "viewer": return ar ? "مشاهد" : "Viewer";
    case "accountant": return ar ? "محاسب" : "Accountant";
    default: return ar ? "مستخدم" : "User";
  }
}

function Glyph({ role }: { role: Role }) {
  switch (role) {
    case "owner":
      // A crown: the person who owns the shop.
      return <svg viewBox="0 0 24 24" aria-hidden><path d="M4 18h16" /><path d="M4 15 3 7l5 3 4-5 4 5 5-3-1 8z" /></svg>;
    case "manager":
      // A shop front with an awning: the person who runs a branch.
      return <svg viewBox="0 0 24 24" aria-hidden><path d="M4 10h16" /><path d="M5 10v9h14v-9" /><path d="M4 10 6 4h12l2 6" /><path d="M9 19v-5h6v5" /></svg>;
    case "cashier":
      // A till roll: the person taking money at the counter.
      return <svg viewBox="0 0 24 24" aria-hidden><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg>;
    case "pharmacist":
      // A mortar and pestle: the person who dispenses.
      return <svg viewBox="0 0 24 24" aria-hidden><path d="M4 11h13a6.5 6.5 0 0 1-6.5 6.5H10.5A6.5 6.5 0 0 1 4 11z" /><path d="M14 4.5 19 9" /><path d="M7 21h9" /></svg>;
    case "viewer":
      // An eye: the person who may look at everything and change nothing.
      return <svg viewBox="0 0 24 24" aria-hidden><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>;
    case "accountant":
      // A ledger: the person who reads the money.
      return <svg viewBox="0 0 24 24" aria-hidden><path d="M5 4h14v16H5z" /><path d="M9 8h6M9 12h6M9 16h3" /></svg>;
    case "storekeeper":
      // A crate: the person who holds the stock.
      return <svg viewBox="0 0 24 24" aria-hidden><path d="M3 8h18v12H3z" /><path d="M3 8l2-4h14l2 4" /><path d="M9 12h6" /></svg>;
    default:
      return <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5" /></svg>;
  }
}

export function PersonMark({
  name,
  role,
  avatarUrl,
  size = "md",
  group = false,
}: {
  name: string;
  role?: string;
  avatarUrl?: string | null;
  size?: "sm" | "md" | "lg";
  group?: boolean;
}) {
  const cls = `tw-avatar tw-avatar-${size} tw-role-${group ? "group" : (role ?? "user")}`;
  if (group) {
    return (
      <span className={cls} aria-hidden>
        <svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="3" /><path d="M3 19c0-2.6 2.7-4 6-4s6 1.4 6 4" /><circle cx="17" cy="10" r="2.4" /><path d="M15.4 15.4c2.6.3 4.6 1.5 4.6 3.6" /></svg>
      </span>
    );
  }
  return (
    <span className={cls} aria-hidden>
      {avatarUrl ? <img src={avatarUrl} alt="" loading="lazy" decoding="async" /> : <Glyph role={role ?? "user"} />}
    </span>
  );
}

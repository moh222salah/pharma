/** The order queued operations reach the server in. A return is meaningless before the sale it
    returns, so returns go after the sales rung before them, but never past the close of the drawer
    their money left: a close counts only what has already landed. */
export function sendOrder<T>(items: T[], op: (item: T) => { type: string; seq: number }): T[] {
  const bySeq = [...items].sort((a, b) => op(a).seq - op(b).seq);
  const out = bySeq.filter((i) => op(i).type !== "return");
  for (const ret of bySeq.filter((i) => op(i).type === "return")) {
    const close = out.findIndex((i) => op(i).type === "shift.close" && op(i).seq > op(ret).seq);
    out.splice(close < 0 ? out.length : close, 0, ret);
  }
  return out;
}

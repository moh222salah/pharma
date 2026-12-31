import { test, expect } from "@playwright/test";
import { sendOrder } from "../src/lib/sync-order";

test("a return follows its sale and stays ahead of the drawer's close", () => {
  const ops = [
    { type: "return", seq: 2 }, { type: "sale", seq: 1 }, { type: "shift.close", seq: 3 },
    { type: "sale", seq: 4 }, { type: "return", seq: 5 },
  ];
  expect(sendOrder(ops, (o) => o).map((o) => o.seq)).toEqual([1, 2, 3, 4, 5]);
});

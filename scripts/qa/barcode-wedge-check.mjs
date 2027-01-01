import assert from "node:assert/strict";
import { isWedgeBurst, wedgeCharacter } from "../../src/lib/barcode-wedge";

assert.equal(wedgeCharacter({ key: "8", code: "Digit8" }), "8");
assert.equal(wedgeCharacter({ key: "A", code: "KeyA" }), "A");
assert.equal(wedgeCharacter({ key: "?", code: "Slash" }), "?");
assert.equal(wedgeCharacter({ key: "Shift", code: "ShiftLeft" }), null);
assert.equal(isWedgeBurst({ length: 13, startedAt: 100, endedAt: 280, maxGap: 20 }), true);
assert.equal(isWedgeBurst({ length: 13, startedAt: 100, endedAt: 280, maxGap: 120 }), false);
assert.equal(isWedgeBurst({ length: 5, startedAt: 100, endedAt: 180, maxGap: 20 }), false);
assert.equal(isWedgeBurst({ length: 13, startedAt: 100, endedAt: 1800, maxGap: 20 }), false);

console.log("Barcode wedge checks passed.");

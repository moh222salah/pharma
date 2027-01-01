import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const helper = readFileSync("src/lib/barcode-wedge.ts", "utf8");
const pos = readFileSync("src/components/PosTerminal.tsx", "utf8");
const add = readFileSync("src/components/ScanToAdd.tsx", "utf8");
const form = readFileSync("src/components/ProductForm.tsx", "utf8");
const camera = readFileSync("src/components/CameraScan.tsx", "utf8");
const decoder = readFileSync("src/lib/scan-decode.ts", "utf8");
const api = readFileSync("src/app/api/products/route.ts", "utf8");

assert.match(helper, /event\.key\.length === 1/, "wedge input must preserve printable characters");
assert.match(helper, /endedAt - burst\.startedAt <= 1400/, "scanner burst must be time bounded");
assert.match(helper, /maxGap <= 85/, "ordinary typing must not be treated as a scan");
assert.match(pos, /wedgeCharacter\(e\)/, "cashier must capture printable scanner output");
assert.match(pos, /e\.stopImmediatePropagation\(\)/, "scanner Enter must not trigger first search result");
assert.match(add, /product-barcode-input/, "product page must accept a scan in the barcode field");
assert.match(add, /pharma:close-product-form/, "existing product lookup must close the create form");
assert.match(form, /data-testid="product-barcode-input"/, "product barcode input must be addressable");
assert.match(camera, /width: \{ ideal: 1920 \}/, "camera must avoid slow 4K startup request");
assert.match(decoder, /nativeDetectorPromise/, "native detector must be cached, not recreated per frame");
assert.match(api, /barcode = any\(\$1::text\[\]\)/, "server duplicate checks must include normalized UPC/EAN variants");

console.log("Barcode workflow regression checks passed.");

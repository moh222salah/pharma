# Barcode-first product intake

## Implemented in this change
- Keyboard-wedge scanners (USB/Bluetooth HID): focus the barcode field and scan; Enter/Tab triggers lookup.
- Camera scanning through the browser BarcodeDetector API where supported, using the rear camera preference.
- Exact barcode lookup against existing sellable products first, then the local Egyptian reference catalogue.
- Reference catalogue results are marked unverified and disabled; they are not silently promoted to sellable stock.
- The lookup response carries the data source so the UI can distinguish an existing product from a reference record.

## Important data boundaries
EAN/UPC identifiers identify a trade item; they do not encode a product name, retail price, tax rate, or manufacturer description. These must come from a trusted catalogue or distributor/manufacturer feed.
GS1 DataMatrix may encode GTIN, lot/batch and expiry Application Identifiers. This change does not automatically create inventory batches or assign stock from scanned packaging. Receiving a batch remains an explicit stock operation.

## Current barcode on the supplied package
- EAN-13: 6224000738884
- Printed expiry: 02/2027
- Printed batch: 60 L-E
- The manufacturing string appears as CRC10586 and is not interpreted automatically.
- No price is clearly printed.

## Not yet connected
- A licensed EDA / GS1 Egypt / distributor API. Public Verified by GS1 pages describe product verification and richer API/batch access through commercial arrangements; no unauthenticated public product-enrichment API is assumed.
- Distributor XLSX bulk import and row-level preview/error report.
- OCR extraction for printed batch and expiry when the barcode itself does not contain those values.

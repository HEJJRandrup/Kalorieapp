export const MIN_BARCODE_DIGITS = 8;
export const MAX_BARCODE_DIGITS = 14;

export function normalizeBarcode(value) {
  const digits = String(value ?? '').replace(/[\s-]/g, '');
  if (!/^\d{8,14}$/.test(digits)) return '';
  return digits;
}

export function barcodeDigits(value) {
  return String(value ?? '').replace(/\D/g, '').slice(0, MAX_BARCODE_DIGITS);
}

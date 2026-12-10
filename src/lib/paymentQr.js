import { parsePaymentQr, paymentQrPayload } from '../../shared/paymentQr.js';

export function paymentPath(path, code) {
  return `${path}#qr=${encodeURIComponent(paymentQrPayload(code))}`;
}

export function paymentCodeFromHash(hash) {
  return parsePaymentQr(new URLSearchParams(hash.slice(1)).get('qr'));
}

export function scannedPaymentCode(value) {
  const code = parsePaymentQr(value);
  if (code) return code;
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol) && url.pathname === '/pindai-qr')
      return paymentCodeFromHash(url.hash);
  } catch {
    // QR codes can contain arbitrary text instead of a URL.
  }
  return null;
}

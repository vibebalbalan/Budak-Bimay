export function parsePaymentCode(value) {
  if (typeof value !== 'string') return null;
  const code = value.toUpperCase().replace(/[\s-]/g, '');
  return /^[A-F0-9]{10}$/.test(code) ? code : null;
}

export function paymentQrPayload(value) {
  const code = parsePaymentCode(value);
  if (!code) throw new Error('Kode pembayaran tidak valid.');
  return 'MYUANG:' + code;
}

export function parsePaymentQr(value) {
  if (typeof value !== 'string') return null;
  const match = /^MYUANG(?:-DEMO)?:([\s\S]*)$/i.exec(value.trim());
  return match ? parsePaymentCode(match[1]) : null;
}

let csrf = '';
let onUnauthorized = () => {};
export const configureSession = (token, handler) => {
  csrf = token || '';
  onUnauthorized = handler || (() => {});
};
export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.status = status;
  }
}
export async function api(url, options = {}) {
  let response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    response = await fetch('/api' + url, {
      ...options,
      signal: options.signal || controller.signal,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, ...options.headers },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (error) {
    if (error.name === 'AbortError')
      throw new ApiError('Server terlalu lama merespons. Coba lagi sebentar.');
    throw new ApiError('Server belum bisa dihubungi. Periksa koneksi, lalu coba lagi.');
  } finally {
    clearTimeout(timeout);
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new ApiError('Respons server tidak valid. Coba muat ulang halaman.', response.status);
  }
  if (!response.ok) {
    if (response.status === 401 && url !== '/auth/login') onUnauthorized();
    throw new ApiError(data.error || 'Permintaan belum berhasil. Coba lagi.', response.status);
  }
  return data;
}
export function requestId() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (v) =>
      v.toString(16).padStart(2, '0'),
    ).join('')
  );
}

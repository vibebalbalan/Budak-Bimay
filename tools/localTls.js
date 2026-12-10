import { createPrivateKey, X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function localTlsEnvironment(root, env = process.env) {
  const keys = ['MYUANG_TLS_CERT', 'MYUANG_TLS_KEY', 'MYUANG_TLS_CA', 'MYUANG_TLS_PORT'];
  if (keys.some((key) => env[key] !== undefined)) return env;

  const directory = path.join(root, 'data', 'lan-https');
  const certFile = path.join(directory, 'server.pem');
  const keyFile = path.join(directory, 'server-key.pem');
  const caFile = path.join(directory, 'myuang-local-ca.cer');
  try {
    const certificate = new X509Certificate(readFileSync(certFile));
    const key = createPrivateKey(readFileSync(keyFile));
    const caBytes = readFileSync(caFile);
    const ca = new X509Certificate(caBytes);
    const now = Date.now();
    const current = [certificate, ca].every(
      ({ validFromDate, validToDate }) => validFromDate <= now && now <= validToDate,
    );
    const addresses = Object.values(os.networkInterfaces()).flat();
    const matchesLan = addresses.some(
      ({ family, internal, address }) =>
        family === 'IPv4' && !internal && certificate.checkIP(address),
    );
    if (
      !current ||
      !matchesLan ||
      !ca.ca ||
      !ca.raw.equals(caBytes) ||
      !certificate.checkIssued(ca) ||
      !certificate.verify(ca.publicKey) ||
      !certificate.checkPrivateKey(key)
    ) {
      throw new Error('Sertifikat tidak berlaku untuk alamat LAN aktif.');
    }
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('HTTPS lokal MyUang:', error.message);
    return env;
  }

  return {
    ...env,
    MYUANG_TLS_CERT: certFile,
    MYUANG_TLS_KEY: keyFile,
    MYUANG_TLS_CA: caFile,
    MYUANG_TLS_PORT: Number(env.PORT) === 4443 ? '4444' : '4443',
  };
}

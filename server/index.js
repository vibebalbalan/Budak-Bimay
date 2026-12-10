import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { X509Certificate } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { existsSync, createReadStream, readFileSync, statSync } from 'node:fs';
import { openDatabase } from './database.js';
import { createApi } from './api.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const {
  MYUANG_TLS_CERT: certFile,
  MYUANG_TLS_KEY: keyFile,
  MYUANG_TLS_PORT: tlsPortValue,
  MYUANG_TLS_CA: caFile,
} = process.env;
if (Boolean(certFile) !== Boolean(keyFile))
  throw new Error('Atur MYUANG_TLS_CERT dan MYUANG_TLS_KEY bersama untuk menjalankan HTTPS.');
const tls = certFile ? { cert: readFileSync(certFile), key: readFileSync(keyFile) } : null;
const serverCertificate = tls && new X509Certificate(tls.cert);
const port = Number(process.env.PORT || 4173);
const tlsPort = tlsPortValue === undefined ? null : Number(tlsPortValue);
if (
  tlsPort !== null &&
  (!tls || !Number.isInteger(tlsPort) || tlsPort < 1 || tlsPort > 65535 || tlsPort === port)
)
  throw new Error('MYUANG_TLS_PORT memerlukan sertifikat HTTPS dan port yang berbeda dari PORT.');
const localCA = caFile ? readFileSync(caFile) : null;
const certificateDownloads = new Map();
if (localCA) {
  const certificate = new X509Certificate(localCA);
  if (!tls || !certificate.ca || !certificate.raw.equals(localCA))
    throw new Error(
      'MYUANG_TLS_CA harus berupa sertifikat CA publik dalam format DER untuk HTTPS.',
    );
  const appleProfile = Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadType</key><string>Configuration</string>
  <key>PayloadVersion</key><integer>1</integer>
  <key>PayloadIdentifier</key><string>local.myuang.camera</string>
  <key>PayloadUUID</key><string>A143B232-8257-4F4E-93AD-B66EE0C1380A</string>
  <key>PayloadDisplayName</key><string>MyUang LAN Camera</string>
  <key>PayloadDescription</key><string>Sertifikat HTTPS lokal MyUang untuk pemindai QR.</string>
  <key>PayloadContent</key>
  <array><dict>
    <key>PayloadType</key><string>com.apple.security.root</string>
    <key>PayloadVersion</key><integer>1</integer>
    <key>PayloadIdentifier</key><string>local.myuang.camera.ca</string>
    <key>PayloadUUID</key><string>CC6FA81B-B996-4934-B69E-A3BF91D51BEF</string>
    <key>PayloadDisplayName</key><string>MyUang LAN Camera</string>
    <key>PayloadCertificateFileName</key><string>myuang-local-ca.cer</string>
    <key>PayloadContent</key><data>${localCA.toString('base64')}</data>
  </dict></array>
</dict>
</plist>`);
  certificateDownloads.set('/myuang-local-ca.cer', ['application/x-x509-ca-cert', localCA]);
  certificateDownloads.set('/myuang-local-ca.mobileconfig', [
    'application/x-apple-aspen-config',
    appleProfile,
  ]);
}
const db = openDatabase(process.env.MYUANG_DB || path.join(root, 'data/myuang.sqlite'));
const api = createApi(db);
function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter(({ family, internal }) => family === 'IPv4' && !internal)
    .map(({ address }) => address);
}

function cameraMetadata(req) {
  if (!serverCertificate) return '';
  const { validFromDate, validToDate } = serverCertificate;
  const now = Date.now();
  if (now < validFromDate || now > validToDate) return '';

  let host;
  try {
    host = new URL('http://' + req.headers.host).hostname;
  } catch {
    return '';
  }
  const httpsPort = req.socket.encrypted ? req.socket.localPort : tlsPort;
  if (httpsPort === null) return '';

  const tags = [];
  const hostname = host.startsWith('[') ? host.slice(1, -1) : host;
  const matchesCertificate = isIP(hostname)
    ? serverCertificate.checkIP(hostname)
    : serverCertificate.checkHost(hostname);
  if (!req.socket.encrypted && matchesCertificate)
    tags.push(`  <meta name="myuang-https-port" content="${httpsPort}" />`);

  const addresses = lanAddresses();
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(host);
  const address = loopback
    ? addresses.find((address) => serverCertificate.checkIP(address))
    : matchesCertificate && addresses.find((address) => address === host);
  if (address)
    tags.push(`  <meta name="myuang-payment-origin" content="https://${address}:${httpsPort}" />`);
  return tags.length ? tags.join('\n') + '\n' : '';
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json',
};
async function handle(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=()');
  if (req.url.startsWith('/api/')) return api(req, res);
  const dist = path.join(root, 'dist');
  let filename;
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const download = certificateDownloads.get(pathname);
    if (download) {
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      } else {
        const [type, bytes] = download;
        res.writeHead(200, {
          'Content-Type': type,
          'Cache-Control': 'no-store',
          'Content-Length': bytes.length,
        });
        res.end(req.method === 'HEAD' ? undefined : bytes);
      }
      return;
    }
    filename = path.resolve(dist, '.' + pathname);
  } catch {
    res.writeHead(400);
    res.end();
    return;
  }
  if (!filename.startsWith(dist + path.sep) && filename !== dist) {
    res.writeHead(403);
    res.end();
    return;
  }
  if (!existsSync(filename) || !statSync(filename).isFile()) {
    if (path.extname(filename)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    filename = path.join(dist, 'index.html');
  }
  if (!existsSync(filename)) {
    res.writeHead(503);
    res.end('Jalankan npm run build terlebih dahulu.');
    return;
  }
  res.writeHead(200, {
    'Content-Type': types[path.extname(filename)] || 'application/octet-stream',
    'Cache-Control': filename.includes(path.sep + 'assets' + path.sep)
      ? 'public, max-age=31536000, immutable'
      : 'no-cache',
  });
  if (filename === path.join(dist, 'index.html')) {
    const meta = cameraMetadata(req);
    if (meta) {
      const html = readFileSync(filename, 'utf8').replace('</head>', meta + '  </head>');
      res.end(html);
      return;
    }
  }
  createReadStream(filename).pipe(res);
}
const servers = [];
function listen(server, scheme, port) {
  servers.push(server);
  server.listen(port, '0.0.0.0', () => {
    const boundPort = server.address().port;
    console.log(`MyUang: ${scheme}://localhost:${boundPort}`);
    for (const address of lanAddresses()) {
      if (scheme === 'http' || serverCertificate.checkIP(address)) {
        console.log(`HP / LAN: ${scheme}://${address}:${boundPort}`);
      }
    }
  });
}
if (!tls || tlsPort !== null) listen(http.createServer(handle), 'http', port);
if (tls) listen(https.createServer(tls, handle), 'https', tlsPort ?? port);

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
  db.close();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

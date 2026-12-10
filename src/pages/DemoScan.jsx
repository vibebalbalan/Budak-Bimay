import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, QrCode, X } from 'lucide-react';
import jsQR from 'jsqr';
import { api } from '../lib/api';
import { demoDays, dailyDemoBudget, useDemoCommand, useDemoWallet } from '../lib/demo';
import { paymentCodeFromHash, scannedPaymentCode } from '../lib/paymentQr';
import { Link } from '../lib/router';
import { rupiah } from '../../shared/money';
import {
  Button,
  Field,
  FormError,
  Loading,
  MoneyInput,
  PageHeading,
  useSubmit,
} from '../components/ui';

const maximumPayment = 1_000_000_000;

function decodeQr(context, source, sourceWidth, sourceHeight, maxSize, sourceX = 0, sourceY = 0) {
  const scale = Math.min(1, maxSize / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const { canvas } = context;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.drawImage(source, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, width, height);
  const frame = context.getImageData(0, 0, width, height);
  return jsQR(frame.data, width, height)?.data;
}

function decodeCameraQr(context, preview, guide) {
  const { videoWidth, videoHeight, clientWidth, clientHeight } = preview;
  const coverScale = Math.max(clientWidth / videoWidth, clientHeight / videoHeight);
  if (coverScale > 0 && guide?.offsetWidth) {
    // Map the centered guide to the video pixels and keep room for the QR's white margin.
    const size = Math.min(
      videoWidth,
      videoHeight,
      Math.ceil((guide.offsetWidth * 1.25) / coverScale),
    );
    const x = Math.floor((videoWidth - size) / 2);
    const y = Math.floor((videoHeight - size) / 2);
    const result = decodeQr(context, preview, size, size, 800, x, y);
    if (result) return result;
  }
  return decodeQr(context, preview, videoWidth, videoHeight, 960);
}

function CameraScanner({ onScan, onError, onClose }) {
  const dialog = useRef(null);
  const video = useRef(null);
  const guide = useRef(null);
  const [ready, setReady] = useState(false);
  const [unrecognized, setUnrecognized] = useState(false);
  useEffect(() => {
    const modal = dialog.current;
    const preview = video.current;
    modal.showModal();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    let stream;
    let timer;
    let closed = false;
    function scanFrame() {
      if (closed || preview.readyState < 2 || !preview.videoWidth || !preview.videoHeight) return;
      try {
        const data = decodeCameraQr(context, preview, guide.current);
        if (!data) return;
        const code = scannedPaymentCode(data);
        if (!code) {
          setUnrecognized(true);
          return;
        }
        window.clearInterval(timer);
        onScan(code);
      } catch {
        window.clearInterval(timer);
        onError('Video kamera belum bisa dibaca. Coba buka kamera lagi.');
      }
    }
    function onTrackEnded() {
      onError('Kamera terputus. Coba buka kamera lagi.');
    }
    async function start() {
      try {
        if (!context) throw new Error('Canvas is unavailable');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
          audio: false,
        });
        if (closed) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        stream.getVideoTracks().forEach((track) => track.addEventListener('ended', onTrackEnded));
        preview.srcObject = stream;
        await preview.play();
        if (closed) return;
        setReady(true);
        timer = window.setInterval(scanFrame, 180);
      } catch (error) {
        if (!closed) {
          onError(
            error.name === 'NotAllowedError'
              ? 'Izinkan akses kamera di browser, lalu buka kamera lagi.'
              : 'Kamera belum bisa dibuka. Coba lagi atau masukkan kode pendek.',
          );
        }
      }
    }
    function onVisibility() {
      if (document.hidden) onClose();
    }
    document.addEventListener('visibilitychange', onVisibility);
    start();
    return () => {
      closed = true;
      window.clearInterval(timer);
      stream?.getVideoTracks().forEach((track) => track.removeEventListener('ended', onTrackEnded));
      stream?.getTracks().forEach((track) => track.stop());
      preview.srcObject = null;
      document.removeEventListener('visibilitychange', onVisibility);
      modal.close();
    };
  }, [onScan, onError, onClose]);
  return (
    <dialog
      ref={dialog}
      className="demo-camera"
      aria-labelledby="demo-camera-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <video ref={video} playsInline muted autoPlay aria-label="Pratinjau kamera" />
      <div className="demo-camera-header">
        <h2 id="demo-camera-title">Pindai QR pembayaran</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Tutup kamera">
          <X size={24} aria-hidden="true" />
        </button>
      </div>
      {ready ? (
        <>
          <div ref={guide} className="demo-camera-guide" aria-hidden="true" />
          <p className="demo-camera-hint" aria-live="polite">
            {unrecognized
              ? 'Arahkan kamera ke QR pembayaran MyUang.'
              : 'Posisikan QR di dalam bingkai. Tagihan akan terbuka otomatis.'}
          </p>
        </>
      ) : (
        <Loading label="Membuka kamera…" />
      )}
      <button type="button" className="btn btn-secondary demo-camera-fallback" onClick={onClose}>
        Masukkan kode pendek
      </button>
    </dialog>
  );
}

export default function DemoScan() {
  const hasCameraStream = Boolean(navigator.mediaDevices?.getUserMedia);
  const httpsPort = document.querySelector('meta[name="myuang-https-port"]')?.content;
  const httpsScanner =
    !hasCameraStream && httpsPort
      ? `https://${window.location.hostname}:${httpsPort}/pindai-qr`
      : null;
  const [code, setCode] = useState('');
  const [invoice, setInvoice] = useState(null);
  const [enteredAmount, setEnteredAmount] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [scanning, setScanning] = useState(
    () =>
      hasCameraStream && navigator.maxTouchPoints > 0 && !paymentCodeFromHash(window.location.hash),
  );
  const [searching, setSearching] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const lookupGuard = useRef(false);
  const photoInput = useRef(null);
  const wallet = useDemoWallet();
  const command = useDemoCommand();
  const lookup = useCallback(async (value) => {
    if (lookupGuard.current) return;
    lookupGuard.current = true;
    setSearching(true);
    setLookupError('');
    setEnteredAmount('');
    try {
      setInvoice(await api('/demo/invoice?code=' + encodeURIComponent(value)));
    } catch (error) {
      setLookupError(error.message);
    } finally {
      lookupGuard.current = false;
      setSearching(false);
    }
  }, []);
  const closeCamera = useCallback(() => setScanning(false), []);
  const cameraError = useCallback((message) => {
    setScanning(false);
    setLookupError(message);
  }, []);
  const openScannedInvoice = useCallback(
    (code) => {
      setScanning(false);
      return lookup(code);
    },
    [lookup],
  );
  const balance = wallet.data?.wallet.balance;
  const reserved = wallet.data?.wallet.reserved;
  const openAmount = invoice?.amount === null;
  const amount = openAmount ? Number(enteredAmount) : invoice?.amount;
  const validAmount = Number.isSafeInteger(amount) && amount > 0 && amount <= maximumPayment;
  const afterBalance = validAmount && balance !== undefined ? balance - amount : null;
  const payment = useSubmit(async () => {
    if (openAmount && !validAmount) throw new Error('Masukkan nominal Rupiah yang valid.');
    const body = openAmount ? { code: invoice.code, amount } : { code: invoice.code };
    setReceipt(await command('/demo/payment', body));
    wallet.refresh();
  });
  useEffect(() => {
    function openLinkedInvoice() {
      const { pathname, search, hash } = window.location;
      if (pathname !== '/pindai-qr') return;
      const code = paymentCodeFromHash(hash);
      if (!code || lookupGuard.current) return;
      window.history.replaceState(window.history.state, '', pathname + search);
      setInvoice(null);
      setReceipt(null);
      setScanning(false);
      lookup(code);
    }
    openLinkedInvoice();
    window.addEventListener('hashchange', openLinkedInvoice);
    window.addEventListener('popstate', openLinkedInvoice);
    return () => {
      window.removeEventListener('hashchange', openLinkedInvoice);
      window.removeEventListener('popstate', openLinkedInvoice);
    };
  }, [lookup]);
  function startCamera() {
    setLookupError('');
    setScanning(true);
  }
  async function readPhoto(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setReadingPhoto(true);
    setLookupError('');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const context = document.createElement('canvas').getContext('2d');
      const result =
        context && decodeQr(context, image, image.naturalWidth, image.naturalHeight, 1200);
      if (!result) throw new Error('QR unreadable');
      const paymentCode = scannedPaymentCode(result);
      if (paymentCode) await openScannedInvoice(paymentCode);
      else setLookupError('Kode ini bukan QR pembayaran MyUang.');
    } catch {
      setLookupError('QR belum terbaca dari foto. Coba lebih dekat atau gunakan kode pendek.');
    } finally {
      URL.revokeObjectURL(url);
      setReadingPhoto(false);
    }
  }
  function reset() {
    setCode('');
    setReceipt(null);
    setInvoice(null);
    setEnteredAmount('');
    setLookupError('');
    payment.clearError();
  }
  return (
    <>
      <PageHeading title="Pindai QR" subtitle="Bayar tagihan kantin dengan saldo MyUang." />
      {receipt ? (
        <section className="panel demo-pay-card demo-receipt" aria-live="polite">
          <span className="demo-receipt-icon">
            <Check size={30} aria-hidden="true" />
          </span>
          <h2>Pembayaran berhasil</h2>
          <strong>{rupiah(receipt.amount)}</strong>
          <dl className="detail-list">
            <div>
              <dt>Dibayar ke</dt>
              <dd>{receipt.counterparty}</dd>
            </div>
            <div>
              <dt>Saldo MyUang tersisa</dt>
              <dd>{rupiah(receipt.balanceAfter)}</dd>
            </div>
            <div>
              <dt>Referensi transaksi</dt>
              <dd>{receipt.id}</dd>
            </div>
          </dl>
          <Link to="/dompet" className="btn btn-primary">
            Lihat riwayat
          </Link>
          <Button
            variant="secondary"
            onClick={() => {
              reset();
              setScanning(hasCameraStream);
            }}
          >
            Pindai lagi
          </Button>
        </section>
      ) : invoice ? (
        <section className="panel demo-pay-card">
          <h2>Periksa pembayaran</h2>
          <form className="form-stack" onSubmit={payment.submit}>
            <dl className="detail-list">
              <div>
                <dt>Penerima</dt>
                <dd>{invoice.merchant}</dd>
              </div>
              {!openAmount && (
                <div>
                  <dt>Nominal</dt>
                  <dd>{rupiah(invoice.amount)}</dd>
                </div>
              )}
              {balance !== undefined && (
                <div>
                  <dt>Saldo MyUang</dt>
                  <dd>{rupiah(balance)}</dd>
                </div>
              )}
              {!openAmount && afterBalance !== null && afterBalance >= 0 && (
                <div>
                  <dt>Jatah setelah bayar · {demoDays} hari</dt>
                  <dd>{rupiah(dailyDemoBudget(afterBalance, reserved))}/hari</dd>
                </div>
              )}
            </dl>
            {openAmount && (
              <>
                <MoneyInput
                  label="Nominal pembayaran"
                  value={enteredAmount}
                  onChange={(value) => {
                    setEnteredAmount(value);
                    payment.clearError();
                  }}
                  max={maximumPayment}
                  disabled={payment.pending}
                />
                {afterBalance !== null && afterBalance >= 0 && (
                  <dl className="detail-list" aria-live="polite">
                    <div>
                      <dt>Saldo setelah bayar</dt>
                      <dd>{rupiah(afterBalance)}</dd>
                    </div>
                    <div>
                      <dt>Jatah setelah bayar · {demoDays} hari</dt>
                      <dd>{rupiah(dailyDemoBudget(afterBalance, reserved))}/hari</dd>
                    </div>
                  </dl>
                )}
              </>
            )}
            <FormError error={payment.error} />
            <Button type="submit" loading={payment.pending}>
              Bayar sekarang
            </Button>
            <Button variant="secondary" onClick={reset} disabled={payment.pending}>
              Ganti kode
            </Button>
          </form>
        </section>
      ) : (
        <section className="panel demo-pay-card">
          <div className="demo-scan-intro">
            <span>
              <QrCode size={32} aria-hidden="true" />
            </span>
            <h2>QR pembayaran</h2>
            <p>
              {hasCameraStream
                ? 'Arahkan kamera ke QR Kantin Sekolah untuk membuka tagihan secara otomatis.'
                : httpsScanner
                  ? 'Gunakan alamat HTTPS untuk memindai langsung dengan kamera.'
                  : window.isSecureContext
                    ? 'Kamera langsung tidak tersedia di browser ini. Gunakan foto QR atau kode pendek.'
                    : 'Buka MyUang lewat HTTPS untuk memindai langsung dengan kamera.'}
            </p>
          </div>
          {httpsScanner && (
            <a href={httpsScanner} className="btn btn-primary">
              <Camera size={19} aria-hidden="true" /> Buka pemindai langsung
            </a>
          )}
          {hasCameraStream && (
            <Button onClick={startCamera} disabled={searching || readingPhoto}>
              <Camera size={19} aria-hidden="true" /> Aktifkan kamera
            </Button>
          )}
          <Button
            variant="secondary"
            onClick={() => photoInput.current.click()}
            loading={readingPhoto}
            disabled={searching}
          >
            Pilih foto QR
          </Button>
          <input ref={photoInput} type="file" accept="image/*" hidden onChange={readPhoto} />
          <form
            className="form-stack demo-code-form"
            onSubmit={(event) => {
              event.preventDefault();
              lookup(code);
            }}
          >
            <Field
              label="Kode pendek"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="Contoh 12ABC-345DE"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={24}
              disabled={searching || readingPhoto}
              required
            />
            <FormError error={lookupError} />
            <Button type="submit" variant="secondary" loading={searching} disabled={readingPhoto}>
              Lihat tagihan
            </Button>
          </form>
        </section>
      )}
      {scanning && (
        <CameraScanner onScan={openScannedInvoice} onError={cameraError} onClose={closeCamera} />
      )}
    </>
  );
}

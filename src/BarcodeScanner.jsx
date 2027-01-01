import { useEffect, useRef, useState } from 'react';
import { barcodeDigits, MAX_BARCODE_DIGITS, MIN_BARCODE_DIGITS, normalizeBarcode } from '../shared/barcode.js';

const SCAN_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];

function cameraErrorText(error) {
  const name = error?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Kameraet blev ikke tilladt. Indtast stregkoden herunder.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') {
    return 'Der blev ikke fundet et kamera. Indtast stregkoden herunder.';
  }
  return 'Kameraet kunne ikke startes. Indtast stregkoden herunder.';
}

async function startNativeDetector(video, onCode, signal) {
  if (typeof window.BarcodeDetector !== 'function') return null;
  let detector;
  try {
    detector = new window.BarcodeDetector({ formats: SCAN_FORMATS });
  } catch {
    detector = new window.BarcodeDetector();
  }
  let stopped = false;
  const stop = () => {
    stopped = true;
  };
  const tick = async () => {
    if (stopped || signal.aborted) return;
    if (video.readyState >= 2) {
      try {
        const codes = await detector.detect(video);
        const raw = codes?.[0]?.rawValue;
        const barcode = normalizeBarcode(raw);
        if (barcode) {
          onCode(barcode);
          return;
        }
      } catch {
        // Keep scanning if a frame cannot be read.
      }
    }
    if (!stopped && !signal.aborted) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return { stop };
}

async function startZxing(video, onCode) {
  const { BarcodeFormat, BrowserMultiFormatReader } = await import('@zxing/browser');
  const reader = new BrowserMultiFormatReader();
  reader.possibleFormats = [
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.CODE_128,
  ];
  return reader.decodeFromConstraints(
    { audio: false, video: { facingMode: { ideal: 'environment' } } },
    video,
    (result) => {
      const barcode = normalizeBarcode(result?.getText?.());
      if (barcode) onCode(barcode);
    },
  );
}

export default function BarcodeScanner({ busy, error, onLookup, onCancel }) {
  const videoRef = useRef(null);
  const handled = useRef(false);
  const onLookupRef = useRef(onLookup);
  const [typed, setTyped] = useState('');
  const [cameraState, setCameraState] = useState('starting');
  const [cameraError, setCameraError] = useState('');
  const [localError, setLocalError] = useState('');
  onLookupRef.current = onLookup;

  useEffect(() => {
    if (!busy) handled.current = false;
  }, [busy]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    const abort = new AbortController();
    let stream = null;
    let controls = null;
    handled.current = false;

    function accept(code) {
      if (handled.current || abort.signal.aborted) return;
      handled.current = true;
      onLookupRef.current(code);
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState('unavailable');
        setCameraError('Kameraet kan ikke bruges her. Indtast stregkoden herunder.');
        return;
      }
      try {
        if (typeof window.BarcodeDetector === 'function') {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: { ideal: 'environment' } },
          });
          if (abort.signal.aborted) {
            stream.getTracks().forEach((track) => track.stop());
            return;
          }
          video.srcObject = stream;
          await video.play();
          controls = await startNativeDetector(video, accept, abort.signal);
          if (!controls) throw new Error('detector');
        } else {
          controls = await startZxing(video, accept);
        }
        if (abort.signal.aborted) {
          controls?.stop?.();
          return;
        }
        setCameraState('ready');
      } catch (err) {
        if (abort.signal.aborted) return;
        stream?.getTracks?.().forEach((track) => track.stop());
        video.srcObject = null;
        setCameraState('unavailable');
        setCameraError(cameraErrorText(err));
      }
    }

    start();
    return () => {
      abort.abort();
      controls?.stop?.();
      stream?.getTracks?.().forEach((track) => track.stop());
      if (video.srcObject) {
        video.srcObject.getTracks?.().forEach((track) => track.stop());
        video.srcObject = null;
      }
    };
  }, []);

  function submitTyped(event) {
    event.preventDefault();
    const barcode = normalizeBarcode(typed);
    if (!barcode) {
      setLocalError(`Stregkoden skal være ${MIN_BARCODE_DIGITS} til ${MAX_BARCODE_DIGITS} cifre.`);
      return;
    }
    setLocalError('');
    onLookup(barcode);
  }

  return (
    <div className="stack barcode-scan">
      <p className="muted small-text">
        Ret kameraet mod stregkoden på varen, eller skriv nummeret hvis kameraet ikke kan scanne.
      </p>
      <div className={`barcode-preview ${cameraState === 'ready' ? 'ready' : ''} ${cameraState === 'unavailable' ? 'hidden' : ''}`}>
        <video
          ref={videoRef}
          className="barcode-video"
          playsInline
          muted
          autoPlay
          data-testid="barcode-video"
        />
        {cameraState === 'starting' && <p className="barcode-preview-status">Starter kameraet…</p>}
      </div>
      {cameraError && (
        <p className="notice warn" role="status">{cameraError}</p>
      )}
      {busy && <p className="muted small-text" role="status">Slår stregkoden op…</p>}
      {(error || localError) && (
        <p className="notice error" role="alert">{error || localError}</p>
      )}
      <form className="stack" onSubmit={submitTyped} noValidate>
        <label className="field">
          <span>Stregkode</span>
          <input
            value={typed}
            inputMode="numeric"
            autoComplete="off"
            maxLength={MAX_BARCODE_DIGITS + 4}
            placeholder="Fx 5700426101019"
            data-testid="barcode-input"
            onChange={(e) => {
              setTyped(barcodeDigits(e.target.value));
              setLocalError('');
            }}
          />
        </label>
        <div className="row">
          <button type="button" className="btn grow" onClick={onCancel} disabled={busy}>
            Tilbage
          </button>
          <button type="submit" className="btn primary grow" disabled={busy} data-testid="barcode-lookup">
            {busy ? 'Slår op…' : 'Slå op'}
          </button>
        </div>
      </form>
    </div>
  );
}

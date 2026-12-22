import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Image as ImageIcon, LifeBuoy, Send, X } from 'lucide-react';
import { fetchBugReportConfigApi, sendBugReportApi } from '../lib/api';

interface BugReportPanelProps {
  token: string;
  familyName: string;
  familySlug: string;
  appVersionName: string;
}

const MAX_IMAGE_EDGE = 1280;

/** A képernyőképet kicsinyítjük és JPG-be tesszük, hogy biztosan felférjen. */
async function fileToCompressedDataUrl(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('A kép beolvasása nem sikerült.'));
    reader.readAsDataURL(file);
  });

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('A kép megnyitása nem sikerült.'));
    img.src = dataUrl;
  });

  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.72);
}

export const BugReportPanel: React.FC<BugReportPanelProps> = ({
  token,
  familyName,
  familySlug,
  appVersionName,
}) => {
  const [message, setMessage] = useState('');
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentInfo, setSentInfo] = useState<string | null>(null);
  const [emailConfigured, setEmailConfigured] = useState<boolean | null>(null);
  const [recipient, setRecipient] = useState<string>('help@mifoto.hu');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    fetchBugReportConfigApi()
      .then((cfg) => {
        if (!active) return;
        setEmailConfigured(cfg.emailConfigured);
        setRecipient(cfg.recipient);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const handleFile = async (file: File | undefined) => {
    setError(null);
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setError('Csak kép csatolható (PNG vagy JPG).');
      return;
    }
    try {
      setScreenshot(await fileToCompressedDataUrl(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'A kép feldolgozása nem sikerült.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSentInfo(null);
    if (message.trim().length < 10) {
      setError('Írja le néhány mondatban, mi a hiba (legalább 10 karakter).');
      return;
    }
    setBusy(true);
    try {
      const res = await sendBugReportApi(token, {
        message: message.trim(),
        screenshot,
        diagnostics: {
          'Böngésző': navigator.userAgent,
          'Képernyő': `${window.screen.width}x${window.screen.height}`,
          'Oldal címe': window.location.href,
          'Bejelentés ideje': new Date().toISOString(),
        },
      });
      setMessage('');
      setScreenshot(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSentInfo(
        res.emailStatus === 'sent'
          ? `Köszönjük! A bejelentés elment e-mailben a(z) ${res.recipient} címre.`
          : res.emailStatus === 'pending'
            ? 'Köszönjük! A bejelentés elmentve. (Az e-mail küldés még nincs beállítva a szerveren, de a bejelentést látjuk.)'
            : 'Köszönjük! A bejelentés elmentve, de az e-mail küldés most nem sikerült — a bejelentést így is látjuk.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'A bejelentés küldése nem sikerült.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <LifeBuoy className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Hibabejelentés</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Írja le, mi nem működik. A bejelentéshez automatikusan mellékeljük az app verzióját,
              az utolsó jelzés idejét és a jelenlegi beállításokat — ezeket nem kell begépelnie.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="bug-message" className="block text-xs font-medium text-slate-700 mb-1">
              Mi a hiba?
            </label>
            <textarea
              id="bug-message"
              rows={6}
              value={message}
              onChange={(e) => {
                setError(null);
                setMessage(e.target.value);
              }}
              placeholder="Pl. A telefon nem zárol, pedig a szülői oldalon zároltnak látszik. Tegnap este 20 óra körül kezdődött."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="bug-screenshot" className="block text-xs font-medium text-slate-700">
              Képernyőkép (nem kötelező)
            </label>
            <input
              id="bug-screenshot"
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleFile(e.target.files?.[0])}
              className="block w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
            />
            {screenshot && (
              <div className="relative inline-block">
                <img
                  src={screenshot}
                  alt="Csatolt képernyőkép előnézete"
                  className="max-h-48 rounded-lg border border-slate-200"
                />
                <button
                  type="button"
                  onClick={() => {
                    setScreenshot(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  aria-label="Kép eltávolítása"
                  className="absolute -top-2 -right-2 p-1 rounded-full bg-white border border-slate-300 text-slate-600 hover:text-red-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {!screenshot && (
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" />
                A kép automatikusan kicsinyítve megy el.
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg"
            >
              {error}
            </div>
          )}

          {sentInfo && (
            <div className="px-3.5 py-2.5 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{sentInfo}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            <Send className="w-4 h-4" />
            {busy ? 'Küldés...' : 'Bejelentés küldése'}
          </button>
        </form>
      </div>

      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-1">
        <div>
          <span className="text-slate-500">Család:</span>{' '}
          <span className="font-medium text-slate-800">{familyName}</span>{' '}
          <span className="font-mono text-slate-500">/cs/{familySlug}</span>
        </div>
        <div>
          <span className="text-slate-500">Szülői oldal verziója:</span> {appVersionName}
        </div>
        <div>
          <span className="text-slate-500">Címzett:</span> {recipient}
          {emailConfigured === false && ' (e-mail küldés még nincs beállítva)'}
        </div>
      </div>
    </section>
  );
};

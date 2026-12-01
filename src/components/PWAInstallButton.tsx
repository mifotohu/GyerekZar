import React, { useState } from 'react';
import { PlusSquare, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0'
            : 'inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0'
        }
      >
        <PlusSquare className="w-3.5 h-3.5" />
        Ikon kirakása telefonra
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Szülői vezérlőikon kirakása a kezdőképernyőre
                  </h3>
                  <p className="text-xs text-slate-500">
                    Így egyetlen koppintással megnyitható, mintha külön alkalmazás lenne.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
                aria-label="Bezárás"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-sm text-slate-700">
                <div className="font-semibold text-slate-900">iPhone / iPad (Safari):</div>
                <ol className="list-decimal list-inside space-y-1.5">
                  <li>
                    Koppints alul a <span className="font-medium">Megosztás</span> ikonra (négyzet
                    felfelé mutató nyíllal).
                  </li>
                  <li>
                    Görgess le, és válaszd a{' '}
                    <span className="font-medium">Főképernyőhöz adás</span> lehetőséget.
                  </li>
                  <li>
                    Koppints a jobb felső sarokban a <span className="font-medium">Hozzáadás</span>{' '}
                    gombra.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-700">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="font-semibold text-slate-900">Android telefonon (Chrome):</div>
                  <ol className="list-decimal list-inside space-y-1.5">
                    <li>Nyisd meg ezt az oldalt a telefonod Chrome böngészőjében.</li>
                    <li>
                      Koppints a jobb felső sarokban a{' '}
                      <span className="font-medium">három pöttyre (⋮)</span>.
                    </li>
                    <li>
                      Válaszd az <span className="font-medium">Alkalmazás telepítése</span> vagy a{' '}
                      <span className="font-medium">Hozzáadás a kezdőképernyőhöz</span> menüpontot,
                      majd nyomj a <span className="font-medium">Hozzáadás / Telepítés</span>{' '}
                      gombra.
                    </li>
                  </ol>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                  <div className="font-semibold text-slate-900">Samsung böngészőben:</div>
                  <p>
                    Koppints alul a <span className="font-medium">három vonalra (☰)</span> →{' '}
                    <span className="font-medium">Oldal hozzáadása ide</span> →{' '}
                    <span className="font-medium">Kezdőképernyő</span>.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              Rendben
            </button>
          </div>
        </div>
      )}
    </>
  );
};

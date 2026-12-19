import React, { useState } from 'react';
import { KeyRound, Lock } from 'lucide-react';
import { changePinApi } from '../lib/api';

interface PinSecurityPanelProps {
  token: string;
  onLockSession: () => void;
  onOpenChildPreview?: () => void;
}

export const PinSecurityPanel: React.FC<PinSecurityPanelProps> = ({
  token,
  onLockSession,
  onOpenChildPreview,
}) => {
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    if (!/^\d{4,8}$/.test(newPin)) {
      setError('Az új PIN-kódnak 4–8 számjegyből kell állnia.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('Az új PIN-kódok nem egyeznek.');
      return;
    }

    setSaving(true);
    try {
      await changePinApi(token, currentPin, newPin);
      setMessage('A szülői PIN-kód sikeresen frissítve.');
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nem sikerült a PIN-kód módosítása.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Szülői PIN-kód</h2>
              <p className="text-sm text-slate-500">
                Ezzel léphet be a szülői felületre és oldhatja fel a lezárt telefont.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLockSession}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Lock className="w-3.5 h-3.5" />
            Kijelentkezés
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="cur-pin" className="block text-sm font-medium text-slate-700 mb-1">
              Jelenlegi PIN-kód
            </label>
            <input
              id="cur-pin"
              type="password"
              inputMode="numeric"
              maxLength={8}
              required
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="new-pin" className="block text-sm font-medium text-slate-700 mb-1">
                Új PIN-kód (4–8 számjegy)
              </label>
              <input
                id="new-pin"
                type="password"
                inputMode="numeric"
                maxLength={8}
                required
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label htmlFor="rep-pin" className="block text-sm font-medium text-slate-700 mb-1">
                Új PIN-kód újra
              </label>
              <input
                id="rep-pin"
                type="password"
                inputMode="numeric"
                maxLength={8}
                required
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {message && (
            <div className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
              {message}
            </div>
          )}
          {error && (
            <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
              {error}
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              {saving ? 'Mentés...' : 'PIN-kód frissítése'}
            </button>
          </div>
        </form>
      </section>

      {onOpenChildPreview && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Kipróbálás gyerek telefon nézetben
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Nézze meg, hogyan látja a gyermeke a tiltást és a zárolási képernyőt.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenChildPreview}
            className="px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Előnézet megnyitása
          </button>
        </section>
      )}
    </div>
  );
};

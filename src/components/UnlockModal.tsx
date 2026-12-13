import { KeyRound, LockOpen, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';

interface UnlockModalProps {
  expectedPassword: string;
  isLocalMode: boolean;
  onUnlock: () => void;
  onClose: () => void;
}

export function UnlockModal({
  expectedPassword,
  isLocalMode,
  onUnlock,
  onClose,
}: UnlockModalProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (password.trim() === expectedPassword) {
      onUnlock();
      onClose();
    } else {
      setError('Senha incorreta. Tente novamente.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-amber-500/25 bg-[#10182b] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Credencial de Ministro</h2>
              <p className="text-xs text-slate-400">
                Digite a senha do grupo para editar jogos e sortear.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="ministry-password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Senha do Ministério
            </label>
            <input
              id="ministry-password"
              type="password"
              autoFocus
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
              placeholder="Digite a senha do grupo..."
              className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
            />
            {error && <p className="mt-2 text-xs font-medium text-rose-400">{error}</p>}
            {isLocalMode && expectedPassword === 'gameplay' && (
              <p className="mt-2 text-xs text-slate-400">
                Senha padrão inicial: <code className="font-mono-code rounded bg-slate-800 px-1.5 py-0.5 text-amber-300">gameplay</code> (você pode alterar nas Configurações).
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400"
            >
              <LockOpen className="h-4 w-4" />
              Desbloquear
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

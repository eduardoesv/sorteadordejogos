import {
  AlertTriangle,
  Download,
  Save,
  Settings,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { MinistrySettings, MinistryState, WeightStep } from '../types';

interface SettingsModalProps {
  state: MinistryState;
  onSaveSettings: (settings: MinistrySettings) => Promise<void>;
  onImportState: (imported: MinistryState) => Promise<void>;
  onClearAllData: () => Promise<void>;
  onClose: () => void;
}

export function SettingsModal({
  state,
  onSaveSettings,
  onImportState,
  onClearAllData,
  onClose,
}: SettingsModalProps) {
  const [ministryName, setMinistryName] = useState(state.settings.ministryName);
  const [weightStep, setWeightStep] = useState<WeightStep>(state.settings.weightStep);
  const [adminPassword, setAdminPassword] = useState(state.settings.adminPassword);
  const [saving, setSaving] = useState(false);
  const [importError, setImportError] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearConfirmText, setClearConfirmText] = useState('');
  const [clearing, setClearing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canConfirmClear = clearConfirmText.trim().toLowerCase() === 'excluir';

  const handleClearData = async () => {
    if (!canConfirmClear || clearing) return;
    setClearing(true);
    try {
      await onClearAllData();
      onClose();
    } finally {
      setClearing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ministryName.trim() || !adminPassword.trim()) return;
    setSaving(true);
    try {
      await onSaveSettings({
        ministryName: ministryName.trim(),
        weightStep,
        adminPassword: adminPassword.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ministerio-gameplay-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as MinistryState;
      if (!Array.isArray(parsed.slots) || !Array.isArray(parsed.history)) {
        throw new Error('Formato inválido');
      }
      await onImportState({
        ...parsed,
        activeDecreeIds:
          Array.isArray(parsed.activeDecreeIds) && parsed.activeDecreeIds.length === 2
            ? parsed.activeDecreeIds
            : [parsed.history[0]?.id ?? null, parsed.history[1]?.id ?? null],
        settings: {
          ...state.settings,
          ...(parsed.settings ?? {}),
        },
        updatedAt: Date.now(),
      });
      onClose();
    } catch {
      setImportError('Arquivo JSON inválido para restauração.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-amber-500/25 bg-[#10182b] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Regimento do Ministério</h2>
              <p className="text-xs text-slate-400">
                Ajuste o crescimento de peso, o nome e a senha do grupo.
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Nome do Órgão / Site
            </label>
            <input
              type="text"
              value={ministryName}
              onChange={(e) => setMinistryName(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-2.5 text-sm text-white outline-none transition focus:border-amber-400"
              required
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Incremento de Peso por Sorteio Não Vencido
            </label>
            <div className="grid grid-cols-2 gap-3">
              {([0.5, 1] as WeightStep[]).map((step) => {
                const active = weightStep === step;
                return (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setWeightStep(step)}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      active
                        ? 'border-amber-400 bg-amber-500/15 text-white ring-1 ring-amber-400/40'
                        : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="font-mono-code text-lg font-bold text-amber-400">
                      +{step === 0.5 ? '0,5' : '1'}
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      {step === 0.5
                        ? 'Progressão suave: 1 → 1,5 → 2 → 2,5'
                        : 'Progressão forte: 1 → 2 → 3 → 4'}
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-slate-400">
              Regra fixa: após vencer, o peso vai para <strong className="text-slate-200">0</strong> no sorteio seguinte, pula para <strong className="text-slate-200">1</strong> no próximo e volta a crescer.
            </p>
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <Shield className="h-3.5 w-3.5 text-amber-400" />
              Senha do Grupo (para editar e sortear)
            </label>
            <input
              type="text"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              className="font-mono-code w-full rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-2.5 text-sm text-white outline-none transition focus:border-amber-400"
              required
            />
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Backup dos Dados
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
              >
                <Upload className="h-3.5 w-3.5" />
                Restaurar JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImport}
                className="hidden"
              />
            </div>
            {importError && <p className="mt-2 text-xs text-rose-400">{importError}</p>}
          </div>

          <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.06] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rose-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                Limpar Dados do Ministério
              </div>
              {!showClearConfirm && (
                <button
                  type="button"
                  onClick={() => {
                    setShowClearConfirm(true);
                    setClearConfirmText('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Limpar Dados
                </button>
              )}
            </div>

            {showClearConfirm ? (
              <div className="mt-3 space-y-2.5">
                <p className="text-xs text-rose-200/90">
                  Isso vai apagar <strong>todos os participantes, jogos e o histórico de sorteios</strong>{' '}
                  (mantendo o nome, incremento e senha do Ministério). Para confirmar, digite{' '}
                  <code className="font-mono-code rounded bg-rose-950/80 px-1.5 py-0.5 font-bold text-rose-200">
                    excluir
                  </code>{' '}
                  abaixo:
                </p>
                <input
                  type="text"
                  value={clearConfirmText}
                  onChange={(e) => setClearConfirmText(e.target.value)}
                  placeholder="Digite excluir para confirmar"
                  className="font-mono-code w-full rounded-lg border border-rose-500/40 bg-slate-950/80 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-rose-400"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowClearConfirm(false);
                      setClearConfirmText('');
                    }}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={!canConfirmClear || clearing}
                    onClick={handleClearData}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {clearing ? 'Limpando...' : 'Confirmar Exclusão'}
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-slate-400">
                Remove todos os participantes, jogos cadastrados e o histórico de decretos.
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
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Salvando...' : 'Salvar Regimento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Download, Maximize2, X } from 'lucide-react';
import { GameSettings, PerformanceMode } from '../game/types';
import { usePWAInstall } from './usePWAInstall';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onResetSave: () => void;
  onClose: () => void;
}

const PERF_OPTIONS: Array<{ id: PerformanceMode; label: string; hint: string }> = [
  { id: 'economico', label: 'Desempenho', hint: 'Mais FPS em celulares simples' },
  { id: 'equilibrado', label: 'Equilibrado', hint: 'Visual bonito e fluido' },
  { id: 'alto', label: 'Alto', hint: 'Sombras, mata cheia e gotas na tela' },
];

export function SettingsModal({ settings, onChange, onResetSave, onClose }: SettingsModalProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [confirmReset, setConfirmReset] = useState(false);
  const [showIOSHint, setShowIOSHint] = useState(false);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        const scr = screen as unknown as { orientation?: { lock?: (o: string) => Promise<void> } };
        if (scr.orientation?.lock) {
          await scr.orientation.lock('landscape').catch(() => {});
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if unsupported
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 sm:p-5">
      {/* Handcrafted cedar-wood and warm aged parchment field logbook styling */}
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border-2 border-[#a87f3d] bg-[#241a12] text-[#f3ebdc] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#4a3624] bg-[#302116] px-5 py-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#f6eedb]">Ajustes</h2>
            <p className="text-xs text-[#bba889]">Gráficos, desempenho, som e controles</p>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#5f4731] bg-[#3c2b1c] text-[#f0e5d1] hover:bg-[#4e3825]"
            aria-label="Fechar ajustes"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="wood-scroll flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Performance Mode */}
          <div>
            <div className="text-sm font-semibold text-[#f3ebdc]">Modo de Desempenho</div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {PERF_OPTIONS.map((opt) => {
                const active = settings.performanceMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => onChange({ ...settings, performanceMode: opt.id })}
                    className={`rounded-lg border px-2.5 py-2.5 text-left transition ${
                      active
                        ? 'border-[#e0b25a] bg-[#3f2e1d] text-[#fbf4e6]'
                        : 'border-[#4a3624] bg-[#1e150e] text-[#c7b9a1] hover:bg-[#2c1f15]'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className="mt-0.5 text-[10px] leading-snug text-[#a9987d]">{opt.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* FPS Counter Toggle */}
          <div className="flex items-center justify-between border-t border-[#3d2c1e] pt-4">
            <div>
              <div className="text-sm font-semibold text-[#f3ebdc]">Mostrar contador de FPS</div>
              <div className="text-xs text-[#a9987d]">Exibe a taxa de quadros no canto da tela</div>
            </div>
            <button
              onClick={() => onChange({ ...settings, showFps: !settings.showFps })}
              className={`relative h-7 w-12 shrink-0 rounded-full border transition ${
                settings.showFps
                  ? 'border-[#e0b25a] bg-[#b58333]'
                  : 'border-[#5a422d] bg-[#1b130c]'
              }`}
              aria-pressed={settings.showFps}
              aria-label="Alternar FPS"
            >
              <span
                className={`block h-5 w-5 rounded-full bg-[#f5ecd9] shadow transition-transform ${
                  settings.showFps ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Audio Sliders */}
          <div className="space-y-3 border-t border-[#3d2c1e] pt-4">
            <div>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="font-semibold text-[#f0e5cf]">Sons da pesca</span>
                <span className="font-mono tabular-nums text-[#d8ab5e]">
                  {Math.round(settings.soundVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.soundVolume}
                onChange={(e) => onChange({ ...settings, soundVolume: Number(e.target.value) })}
                className="brass-slider w-full"
              />
            </div>

            <div>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="font-semibold text-[#f0e5cf]">Ambiente do rio e mata</span>
                <span className="font-mono tabular-nums text-[#d8ab5e]">
                  {Math.round(settings.waterVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.waterVolume}
                onChange={(e) => onChange({ ...settings, waterVolume: Number(e.target.value) })}
                className="brass-slider w-full"
              />
            </div>

            <div>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="font-semibold text-[#f0e5cf]">Sensibilidade da câmera</span>
                <span className="font-mono tabular-nums text-[#d8ab5e]">
                  {settings.cameraSensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.0}
                step={0.1}
                value={settings.cameraSensitivity}
                onChange={(e) => onChange({ ...settings, cameraSensitivity: Number(e.target.value) })}
                className="brass-slider w-full"
              />
            </div>
          </div>

          {/* Fullscreen & Install PWA */}
          <div className="flex flex-wrap gap-2.5 border-t border-[#3d2c1e] pt-4">
            <button
              onClick={toggleFullscreen}
              className="flex h-10 items-center gap-2 rounded-lg border border-[#6b5035] bg-[#362619] px-4 text-xs font-semibold text-[#f3ebdc] hover:bg-[#473322]"
            >
              <Maximize2 className="h-4 w-4 text-[#d8ab5e]" />
              Tela cheia horizontal
            </button>

            {!isInstalled && isInstallable && (
              <button
                onClick={install}
                className="flex h-10 items-center gap-2 rounded-lg border border-[#e0b564] bg-[#b58333] px-4 text-xs font-bold text-[#1c130a] hover:bg-[#c9953e]"
              >
                <Download className="h-4 w-4" />
                Instalar no celular
              </button>
            )}

            {!isInstalled && !isInstallable && isIOS && (
              <button
                onClick={() => setShowIOSHint((v) => !v)}
                className="flex h-10 items-center gap-2 rounded-lg border border-[#6b5035] bg-[#362619] px-4 text-xs font-semibold text-[#f3ebdc]"
              >
                <Download className="h-4 w-4 text-[#d8ab5e]" />
                Adicionar à tela inicial
              </button>
            )}
          </div>

          {showIOSHint && (
            <p className="rounded-lg border border-[#4a3624] bg-[#1a130c] p-3 text-xs text-[#d6c9b3]">
              No Safari, toque em Compartilhar e escolha Adicionar à Tela de Início para jogar em tela cheia.
            </p>
          )}

          {/* Reset Save */}
          <div className="border-t border-[#3d2c1e] pt-4">
            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="text-xs font-medium text-[#b58272] underline-offset-2 hover:text-[#d99d8b] hover:underline"
              >
                Zerar progresso salvo
              </button>
            ) : (
              <div className="flex items-center gap-3">
                <span className="text-xs text-[#e0c7b4]">Apagar moedas, barcos e índice?</span>
                <button
                  onClick={() => {
                    onResetSave();
                    setConfirmReset(false);
                  }}
                  className="rounded-md bg-[#8f2d22] px-3 py-1.5 text-xs font-bold text-[#fff4eb]"
                >
                  Confirmar
                </button>
                <button
                  onClick={() => setConfirmReset(false)}
                  className="text-xs text-[#c7b9a1]"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

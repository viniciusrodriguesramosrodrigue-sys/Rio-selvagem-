import { useState } from 'react';
import { Eye } from 'lucide-react';
import { KEEPNET_MAX_FISH } from '../game/catalog';
import { CatchResult } from '../game/types';

interface CatchModalProps {
  result: CatchResult;
  keepnetCount: number;
  onKeep: () => void;
  onRelease: () => void;
}

export function CatchModal({ result, keepnetCount, onKeep, onRelease }: CatchModalProps) {
  const [inspectingOnly, setInspectingOnly] = useState(false);
  const isFull = keepnetCount >= KEEPNET_MAX_FISH;

  // Unobstructed full-screen 3D fish inspection mode ("Ver Peixe")
  if (inspectingOnly) {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex flex-col items-center gap-2 px-4">
        <div className="rounded-md bg-[#1a130d]/80 px-3 py-1 text-xs font-medium text-[#f2e8d4] shadow">
          Arraste o dedo para girar {result.fish.name} · {result.weightKg.toFixed(2)} kg
        </div>
        <button
          onClick={() => setInspectingOnly(false)}
          className="pointer-events-auto h-11 rounded-lg border-2 border-[#e0b564] bg-[#2a1d13]/95 px-6 text-xs font-bold text-[#faf2e1] shadow-xl active:scale-95"
        >
          Voltar para opções
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center justify-end p-3 sm:p-5">
      <div className="pointer-events-auto w-full max-w-2xl rounded-xl border-2 border-[#b98c44] bg-[#211710]/95 px-4 py-3.5 text-[#f4ecdd] shadow-2xl sm:px-5 sm:py-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#d7b067]">
              {result.leveledUpTo
                ? `Subiu para o Nível ${result.leveledUpTo}!`
                : result.isNewSpecies
                ? 'Nova espécie no Índice'
                : result.isNewRecord
                ? 'Novo recorde de peso'
                : 'Peixe capturado'}
              {result.usedBogaGrip ? ' · Boga Grip e Passaguá' : ' · Na mão'}
            </div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5">
              <h2 className="font-display text-2xl font-bold leading-tight text-[#f7f0e1]">
                {result.fish.name}
              </h2>
              <span className="text-xs italic text-[#b5a78f]">{result.fish.scientificName}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 border-y border-[#4a3624] py-2 sm:border-y-0 sm:border-l sm:py-0 sm:pl-4">
            <div>
              <div className="text-[10px] text-[#baa98b]">Peso</div>
              <div className="font-mono text-base font-bold tabular-nums text-[#f5eedf]">
                {result.weightKg.toFixed(2)} kg
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#baa98b]">Tamanho</div>
              <div className="font-mono text-base font-bold tabular-nums text-[#f5eedf]">
                {result.lengthCm} cm
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#baa98b]">Estimado</div>
              <div className="font-mono text-base font-bold tabular-nums text-[#e0b25a]">
                R$ {result.value}
              </div>
            </div>
            {typeof result.xpGained === 'number' && result.xpGained > 0 && (
              <div>
                <div className="text-[10px] text-[#baa98b]">XP</div>
                <div className="font-mono text-base font-bold tabular-nums text-[#8fd4a4]">
                  +{result.xpGained}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          <button
            onClick={() => setInspectingOnly(true)}
            className="flex h-11 items-center justify-center gap-1.5 rounded-lg border border-[#8c7046] bg-[#2e2319] px-4 text-xs font-semibold text-[#f5ecd9] whitespace-nowrap transition hover:bg-[#3f3021] active:scale-[0.98]"
          >
            <Eye className="h-4 w-4 text-[#e0b25a]" />
            Ver Peixe
          </button>
          <button
            onClick={onKeep}
            disabled={isFull}
            className={`flex h-11 flex-1 items-center justify-center rounded-lg px-4 text-xs font-bold whitespace-nowrap transition sm:flex-none ${
              isFull
                ? 'cursor-not-allowed border border-[#4d3a29] bg-[#2c2118] text-[#8d7d67]'
                : 'border border-[#e0b564] bg-[#b58333] text-[#1c130a] hover:bg-[#c9953e] active:scale-[0.98]'
            }`}
          >
            {isFull ? 'Passaguá cheio' : 'Guardar no Passaguá'}
          </button>
          <button
            onClick={onRelease}
            className="flex h-11 items-center justify-center rounded-lg border border-[#6b5239] bg-[#362619] px-4 text-xs font-semibold text-[#eee4d0] whitespace-nowrap transition hover:bg-[#463222] active:scale-[0.98]"
          >
            Soltar no Rio
          </button>
        </div>
      </div>
    </div>
  );
}

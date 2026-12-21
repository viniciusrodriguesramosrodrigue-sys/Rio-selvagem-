import { useState } from 'react';
import { Backpack, Check, ChevronUp, Fish, Wrench, X } from 'lucide-react';
import {
  ARTIFICIAL_LURES,
  BAIT_BY_ID,
  KEEPNET_MAX_FISH,
  NATURAL_BAITS,
  REEL_BY_ID,
  ROD_BY_ID,
  isArtificialLure,
  isSpinningRodId,
} from '../game/catalog';
import { BaitId, RodId, SaveData } from '../game/types';

interface InventoryBarProps {
  save: SaveData;
  onEquipRod: (id: RodId) => void;
  onEquipBait: (id: BaitId) => void;
  onOpenRodEditor: (rodId: RodId) => void;
  onDrawerChange?: (open: boolean) => void;
}

export function InventoryBar({
  save,
  onEquipRod,
  onEquipBait,
  onOpenRodEditor,
  onDrawerChange,
}: InventoryBarProps) {
  const [openDrawer, setOpenDrawer] = useState<'none' | 'rods' | 'baits' | 'keepnet'>('none');
  const [baitTab, setBaitTab] = useState<'natural' | 'artificial'>(
    isArtificialLure(save.equippedBait) ? 'artificial' : 'natural'
  );

  const toggleDrawer = (target: 'rods' | 'baits' | 'keepnet') => {
    const next = openDrawer === target ? 'none' : target;
    if (next === 'baits') {
      const usingMolinete = isSpinningRodId(save.equippedRod);
      setBaitTab(usingMolinete || isArtificialLure(save.equippedBait) ? 'artificial' : 'natural');
    }
    setOpenDrawer(next);
    onDrawerChange?.(next !== 'none');
  };

  const closeDrawer = () => {
    setOpenDrawer('none');
    onDrawerChange?.(false);
  };

  const equippedRod = save.equippedRod ? ROD_BY_ID[save.equippedRod] : null;
  const equippedBait = BAIT_BY_ID[save.equippedBait];
  const totalValue = save.keepnet.reduce((s, f) => s + f.value, 0);
  const hasMolinete = save.ownedRods.some((r) => isSpinningRodId(r));
  const hasBambu = save.ownedRods.includes('bambu');
  const usingMolinete = !!equippedRod?.isSpinning;

  const isIncompatibleBait =
    (usingMolinete && !isArtificialLure(save.equippedBait)) ||
    (!usingMolinete && !!equippedRod && isArtificialLure(save.equippedBait));

  const baitLabel = isIncompatibleBait
    ? usingMolinete
      ? 'Escolher artificial'
      : 'Escolher natural'
    : isArtificialLure(save.equippedBait)
    ? equippedBait.name
    : `${equippedBait.name} (${save.baitCounts[save.equippedBait] ?? 0})`;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-2.5 z-20 flex flex-col items-center px-2 sm:bottom-3.5">
      {/* ROD PICKER DRAWER ("Minhas Varas") with "Editar Vara" ONLY for Molinete rods! */}
      {openDrawer === 'rods' && (
        <div className="pointer-events-auto mb-2 w-full max-w-md rounded-xl border-2 border-[#a87f3d] bg-[#211710]/96 p-3 text-[#f3ebdc] shadow-2xl">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-display text-sm font-bold text-[#f6eedb]">
              Minhas Varas ({save.ownedRods.length})
            </span>
            <button
              onClick={closeDrawer}
              className="flex h-7 w-7 items-center justify-center rounded border border-[#5f4731] bg-[#362619] text-[#e6d7bd]"
              aria-label="Fechar lista de varas"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {save.ownedRods.length === 0 ? (
            <p className="py-3 text-center text-xs text-[#b8aa92]">
              Vá até a Lojinha do Seu Zé para pegar sua Vara de Bambu grátis!
            </p>
          ) : (
            <div className="wood-scroll flex max-h-[42vh] flex-col gap-1.5 overflow-y-auto pr-1">
              {save.ownedRods.map((rId) => {
                const rod = ROD_BY_ID[rId];
                if (!rod) return null;
                const active = save.equippedRod === rId;
                const customReel = save.rodReels[rId] ? REEL_BY_ID[save.rodReels[rId]!] : null;
                return (
                  <div
                    key={rId}
                    className={`flex items-center gap-1.5 rounded-lg border p-1.5 ${
                      active
                        ? 'border-[#e0b564] bg-[#3c2b1a]'
                        : 'border-[#4a3624] bg-[#2a1e15]'
                    }`}
                  >
                    <button
                      onClick={() => {
                        onEquipRod(rId);
                        closeDrawer();
                      }}
                      className="flex min-w-0 flex-1 items-center justify-between px-2 py-1.5 text-left"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#faf2e1]">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                            style={{ backgroundColor: rod.blankColor }}
                          />
                          <span className="truncate">{rod.name}</span>
                        </div>
                        <div className="mt-0.5 truncate text-[10px] text-[#bfa986]">
                          {rod.isSpinning
                            ? customReel
                              ? customReel.name
                              : 'Carretel Original'
                            : 'Vara simples · Isca natural'}
                        </div>
                      </div>
                      {active && <Check className="ml-2 h-4 w-4 shrink-0 text-[#e6ba62]" />}
                    </button>

                    {/* Show "Editar Vara" ONLY for Molinete rods! */}
                    {rod.isSpinning && (
                      <button
                        onClick={() => {
                          onEquipRod(rId);
                          closeDrawer();
                          onOpenRodEditor(rId);
                        }}
                        className="flex h-9 shrink-0 items-center gap-1 rounded-md border border-[#cfa052]/85 bg-[#233d32] px-2.5 text-[11px] font-bold text-[#e7f5ec] transition hover:bg-[#2c4e3f] active:scale-95 whitespace-nowrap"
                      >
                        <Wrench className="h-3.5 w-3.5 text-[#9fd4b3]" />
                        Editar Vara
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* BAIT & LURE DRAWER — Split cleanly into "Iscas Naturais" and "Iscas Artificiais" tabs! */}
      {openDrawer === 'baits' && (
        <div className="pointer-events-auto mb-2 w-full max-w-md rounded-xl border-2 border-[#a87f3d] bg-[#211710]/96 p-3 text-[#f3ebdc] shadow-2xl">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-display text-sm font-bold text-[#f6eedb]">
              Trocar Isca
            </span>
            <button
              onClick={closeDrawer}
              className="flex h-7 w-7 items-center justify-center rounded border border-[#5f4731] bg-[#362619] text-[#e6d7bd]"
              aria-label="Fechar lista de iscas"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 2 crystal-clear segmented tabs */}
          <div className="mb-2 grid grid-cols-2 gap-1 rounded-lg border border-[#4a3624] bg-[#1a120c] p-1">
            <button
              onClick={() => setBaitTab('natural')}
              className={`h-8 rounded-md text-xs font-bold transition ${
                baitTab === 'natural'
                  ? 'bg-[#b58333] text-[#1c130a]'
                  : 'text-[#cfc0a5] hover:bg-[#2d2015]'
              }`}
            >
              Iscas Naturais
            </button>
            <button
              onClick={() => setBaitTab('artificial')}
              className={`h-8 rounded-md text-xs font-bold transition ${
                baitTab === 'artificial'
                  ? 'bg-[#2c6650] text-[#f3fbf6]'
                  : 'text-[#cfc0a5] hover:bg-[#2d2015]'
              }`}
            >
              Iscas Artificiais ({save.ownedLures.length}/{ARTIFICIAL_LURES.length})
            </button>
          </div>

          <div className="mb-1.5 rounded-md border border-[#4a3624] bg-[#2a1f16] px-2.5 py-1 text-[10px] leading-snug text-[#d4c2a4]">
            {baitTab === 'natural'
              ? usingMolinete
                ? hasBambu
                  ? 'Molinete só usa iscas artificiais. Ao escolher uma isca natural, você troca para a Vara de Bambu.'
                  : 'Molinete só aceita iscas artificiais! Pegue a Vara de Bambu no Seu Zé para usar naturais.'
                : 'Iscas naturais são usadas na Vara de Bambu.'
              : hasMolinete
              ? 'Molinetes usam apenas iscas artificiais (reutilizáveis e sem boia).'
              : 'Compre um Molinete na Lojinha para poder usar iscas artificiais.'}
          </div>

          <div className="wood-scroll grid max-h-[36vh] grid-cols-2 gap-1.5 overflow-y-auto pr-1">
            {baitTab === 'natural'
              ? NATURAL_BAITS.map((bait) => {
                  const qty = save.baitCounts[bait.id as keyof typeof save.baitCounts] ?? 0;
                  const active = save.equippedBait === bait.id && !usingMolinete;
                  const locked = qty <= 0 || (usingMolinete && !hasBambu);
                  return (
                    <button
                      key={bait.id}
                      disabled={locked}
                      onClick={() => {
                        onEquipBait(bait.id);
                        closeDrawer();
                      }}
                      className={`flex h-9 items-center justify-between rounded-lg border px-2 text-left text-[11px] transition ${
                        active
                          ? 'border-[#e0b564] bg-[#422f1c] font-bold text-[#faf2e1]'
                          : !locked
                          ? 'border-[#4a3624] bg-[#2b1f16] text-[#ded2bc] hover:bg-[#38281c]'
                          : 'cursor-not-allowed border-[#3a2b1e] bg-[#221912] text-[#786a57]'
                      }`}
                    >
                      <span className="truncate">{bait.name}</span>
                      <span className="ml-1 font-mono text-[10px] tabular-nums text-[#d8ab5e]">
                        {usingMolinete && !hasBambu ? 'Bambu' : qty}
                      </span>
                    </button>
                  );
                })
              : ARTIFICIAL_LURES.map((lure) => {
                  const owned = save.ownedLures.includes(lure.id as never);
                  const active = save.equippedBait === lure.id && usingMolinete;
                  const locked = !owned || !hasMolinete;
                  return (
                    <button
                      key={lure.id}
                      disabled={locked}
                      onClick={() => {
                        onEquipBait(lure.id);
                        closeDrawer();
                      }}
                      className={`flex h-10 flex-col justify-center rounded-lg border px-2 text-left transition ${
                        active
                          ? 'border-[#e0b564] bg-[#224739] font-bold text-[#faf2e1]'
                          : !locked
                          ? 'border-[#496859] bg-[#1e3128] text-[#dcebe2] hover:bg-[#274034]'
                          : 'cursor-not-allowed border-[#3a2b1e] bg-[#221912] text-[#83735e]'
                      }`}
                    >
                      <span className="truncate text-[11px] leading-tight">{lure.name}</span>
                      <span className="truncate text-[9px] leading-tight text-[#9bd1b5]">
                        {active
                          ? 'Em uso'
                          : owned
                          ? hasMolinete
                            ? 'Só Molinete · Toque'
                            : 'Requer Molinete'
                          : lure.exclusive
                          ? 'Seu Jão'
                          : 'No Seu Zé'}
                      </span>
                    </button>
                  );
                })}
          </div>
        </div>
      )}

      {/* Passaguá (Keepnet) read-only inspection drawer — SELLING ONLY AT SEU ZÉ! */}
      {openDrawer === 'keepnet' && (
        <div className="pointer-events-auto mb-2 w-full max-w-md rounded-xl border-2 border-[#a87f3d] bg-[#211710]/96 p-3 text-[#f3ebdc] shadow-2xl">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <span className="font-display text-sm font-bold text-[#f6eedb]">
                Passaguá ({save.keepnet.length}/{KEEPNET_MAX_FISH})
              </span>
              {totalValue > 0 && (
                <span className="ml-2 font-mono text-xs font-bold tabular-nums text-[#e6b960]">
                  Estimado R$ {totalValue}
                </span>
              )}
            </div>
            <button
              onClick={closeDrawer}
              className="flex h-7 w-7 items-center justify-center rounded border border-[#5f4731] bg-[#362619] text-[#e6d7bd]"
              aria-label="Fechar passaguá"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {save.keepnet.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#b8aa92]">
              Seu passaguá está vazio. Capture peixes e guarde aqui.
            </p>
          ) : (
            <>
              <div className="wood-scroll max-h-[38vh] space-y-1.5 overflow-y-auto pr-1">
                {save.keepnet.map((f) => (
                  <div
                    key={f.uid}
                    className="flex items-center justify-between rounded-lg border border-[#4a3624] bg-[#2b1f16] px-3 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#f5eedf]">{f.name}</span>
                      <span className="ml-2 font-mono text-[11px] tabular-nums text-[#bfb096]">
                        {f.weightKg.toFixed(2)} kg · {f.lengthCm} cm
                      </span>
                    </div>
                    <span className="ml-2 font-mono font-bold tabular-nums text-[#e0b25a]">
                      R$ {f.value}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-2 border-t border-[#4a3624] pt-2 text-center text-[11px] text-[#c7b38f]">
                Vá até a Lojinha do Seu Zé para vender seus peixes.
              </p>
            </>
          )}
        </div>
      )}

      {/* Compact Bottom Inventory Dock — sized neatly to fit landscape mobile between thumb controls */}
      <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-[#a87f3d]/70 bg-[#1c150e]/92 p-1 text-[#f2e8d4] shadow-xl">
        <button
          onClick={() => toggleDrawer('rods')}
          className={`flex h-8 items-center gap-1 rounded-md border px-2 text-[11px] font-semibold whitespace-nowrap transition active:scale-95 ${
            openDrawer === 'rods'
              ? 'border-[#e0b564] bg-[#422f1c] text-[#faf2e1]'
              : 'border-[#7a5d3b] bg-[#2e2116] text-[#f5eedf] hover:bg-[#3b2a1c]'
          }`}
        >
          <span className="text-[#e0b25a]">Vara:</span>
          <span className="max-w-[70px] truncate sm:max-w-[92px]">
            {equippedRod ? equippedRod.name.replace('Vara de ', '').replace('Molinete ', 'M. ') : 'Nenhuma'}
          </span>
          <ChevronUp className={`h-3 w-3 text-[#c7b38f] transition ${openDrawer === 'rods' ? 'rotate-180' : ''}`} />
        </button>

        <button
          onClick={() => toggleDrawer('baits')}
          className={`flex h-8 items-center gap-1 rounded-md border px-2 text-[11px] font-semibold whitespace-nowrap transition active:scale-95 ${
            openDrawer === 'baits'
              ? 'border-[#e0b564] bg-[#422f1c] text-[#faf2e1]'
              : isIncompatibleBait
              ? 'border-[#d97b42] bg-[#3b2416] text-[#ffddc2]'
              : 'border-[#7a5d3b] bg-[#2e2116] text-[#f5eedf] hover:bg-[#3b2a1c]'
          }`}
        >
          <Fish className="h-3 w-3 text-[#d8ab5e]" />
          <span className="max-w-[84px] truncate sm:max-w-[112px]">{baitLabel}</span>
          <ChevronUp className={`h-3 w-3 text-[#c7b38f] transition ${openDrawer === 'baits' ? 'rotate-180' : ''}`} />
        </button>

        <button
          onClick={() => toggleDrawer('keepnet')}
          className={`flex h-8 items-center gap-1 rounded-md border px-2 text-[11px] font-semibold whitespace-nowrap transition active:scale-95 ${
            openDrawer === 'keepnet'
              ? 'border-[#e0b564] bg-[#254236] text-[#faf2e1]'
              : 'border-[#5a7360] bg-[#1e3127] text-[#e8f0e8] hover:bg-[#274033]'
          }`}
        >
          <Backpack className="h-3 w-3 text-[#9fd4b3]" />
          <span className="font-mono tabular-nums">
            {save.keepnet.length}/{KEEPNET_MAX_FISH}
          </span>
        </button>
      </div>
    </div>
  );
}

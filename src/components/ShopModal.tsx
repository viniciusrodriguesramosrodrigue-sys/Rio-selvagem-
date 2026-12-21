import { useState } from 'react';
import { X } from 'lucide-react';
import { BOATS, NATURAL_BAITS, REELS, SHOP_LURES, SHOP_RODS, isSpinningRodId } from '../game/catalog';
import { ArtificialLureId, BaitId, BoatId, NaturalBaitId, ReelId, RodId, SaveData } from '../game/types';

interface ShopModalProps {
  save: SaveData;
  initialTab?: ShopTab;
  onBuyRod: (id: RodId) => void;
  onEquipRod: (id: RodId) => void;
  onBuyReel: (id: ReelId) => void;
  onEquipReel: (rodId: RodId, reelId: ReelId | null) => void;
  onBuyNaturalBait: (id: NaturalBaitId) => void;
  onBuyLure: (id: ArtificialLureId) => void;
  onEquipBait: (id: BaitId) => void;
  onBuyBoat: (id: BoatId) => void;
  onEquipBoat: (id: BoatId) => void;
  onSellKeptFish: (uid: string) => void;
  onSellAllFish: () => void;
  onClose: () => void;
}

export type ShopTab = 'varas' | 'carreteis' | 'iscas' | 'artificiais' | 'barcos' | 'vender';

export function ShopModal({
  save,
  initialTab = 'varas',
  onBuyRod,
  onEquipRod,
  onBuyReel,
  onEquipReel,
  onBuyNaturalBait,
  onBuyLure,
  onEquipBait,
  onBuyBoat,
  onEquipBoat,
  onSellKeptFish,
  onSellAllFish,
  onClose,
}: ShopModalProps) {
  const [tab, setTab] = useState<ShopTab>(initialTab);
  const hasMolinete = save.ownedRods.some((r) => isSpinningRodId(r));
  const activeMolineteId: RodId | null = isSpinningRodId(save.equippedRod)
    ? save.equippedRod
    : save.ownedRods.find((r) => isSpinningRodId(r)) ?? null;
  const totalKeepnetValue = save.keepnet.reduce((sum, f) => sum + f.value, 0);

  return (
    <div className="shop-backdrop-in fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 sm:p-5">
      <div className="shop-panel-in flex h-full max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border-2 border-[#a87f3d] bg-[#211710] text-[#f3ebdc] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#4a3624] bg-[#2c1f15] px-5 py-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#f6eedb]">Lojinha do Seu Zé</h2>
            <p className="text-xs text-[#c7b38f]">
              Saldo:{' '}
              <span className="font-mono font-bold tabular-nums text-[#e6b960]">
                R$ {save.money}
              </span>
              <span className="mx-2 text-[#6e5a42]">·</span>
              <span>Passaguá: {save.keepnet.length} peixe(s)</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#5f4731] bg-[#38281b] text-[#f0e5d1] hover:bg-[#493424]"
            aria-label="Fechar lojinha"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Clean segmented tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#3d2c1e] bg-[#261b12] px-4 py-2 sm:px-5">
          {(
            [
              ['varas', 'Varas'],
              ['carreteis', 'Carretéis'],
              ['iscas', 'Iscas Naturais'],
              ['artificiais', 'Iscas Artificiais'],
              ['barcos', 'Barcos'],
              ['vender', `Vender (${save.keepnet.length})`],
            ] as Array<[ShopTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`h-9 shrink-0 rounded-md px-3.5 text-xs font-semibold transition whitespace-nowrap ${
                tab === id
                  ? 'bg-[#b58333] text-[#1c130a]'
                  : 'text-[#d2c3a8] hover:bg-[#362619]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Scrollable content */}
        <div className="wood-scroll flex-1 overflow-y-auto p-4">
          {tab === 'varas' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SHOP_RODS.map((rod) => {
                const owned = save.ownedRods.includes(rod.id);
                const equipped = save.equippedRod === rod.id;
                const isFreeStarter = rod.price === 0;
                const canAfford = save.money >= rod.price;
                return (
                  <div
                    key={rod.id}
                    className={`flex flex-col justify-between rounded-lg border p-4 ${
                      equipped
                        ? 'border-[#cfa052] bg-[#332418]'
                        : isFreeStarter && !owned
                        ? 'border-[#e0b564] bg-[#352618]'
                        : 'border-[#4a3624] bg-[#291d14]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-lg font-bold text-[#f6eedb]">{rod.name}</h3>
                        <span
                          className="h-3 w-3 shrink-0 rounded-full border border-white/25"
                          style={{ backgroundColor: rod.blankColor }}
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#cbbca1]">{rod.description}</p>
                      <div className="mt-3 flex flex-wrap gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[#e0d2b8]">
                        <span>Arremesso {rod.maxCastDist}m</span>
                        <span>·</span>
                        <span>Linha {rod.lineStrengthKg}kg</span>
                        <span>·</span>
                        <span>Recolhe {rod.reelPower}x</span>
                      </div>
                    </div>
                    <div className="mt-4">
                      {equipped ? (
                        <button
                          disabled
                          className="h-10 w-full rounded-lg border border-[#5f4d32] bg-[#1e3326] text-xs font-semibold text-[#cbe0d0]"
                        >
                          Equipada
                        </button>
                      ) : owned ? (
                        <button
                          onClick={() => onEquipRod(rod.id)}
                          className="h-10 w-full rounded-lg border border-[#cfa052] bg-[#3e2d1e] text-xs font-semibold text-[#f5eedf] hover:bg-[#4e3926]"
                        >
                          Equipar vara
                        </button>
                      ) : (
                        <button
                          onClick={() => onBuyRod(rod.id)}
                          disabled={!canAfford}
                          className={`h-10 w-full rounded-lg text-xs font-bold ${
                            canAfford
                              ? 'border border-[#e0b564] bg-[#b58333] text-[#1c130a] hover:bg-[#c9953e]'
                              : 'cursor-not-allowed border border-[#4a3726] bg-[#2b2017] text-[#8d7d67]'
                          }`}
                        >
                          {isFreeStarter ? 'Pegar Grátis com Seu Zé' : `Comprar · R$ ${rod.price}`}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'carreteis' && (
            <div>
              <p className="mb-3 rounded-lg border border-[#4f3a27] bg-[#2a1f16] px-3.5 py-2 text-xs text-[#d6c6aa]">
                {hasMolinete
                  ? 'Carretéis aumentam distância de arremesso, força da linha e recolhimento. Troque a qualquer momento em Vara → Editar Vara.'
                  : 'Compre um Molinete na aba Varas para instalar estes carretéis.'}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {REELS.map((reel) => {
                  const owned = save.ownedReels.includes(reel.id);
                  const equippedOnActive = activeMolineteId ? save.rodReels[activeMolineteId] === reel.id : false;
                  const canAfford = save.money >= reel.price;
                  return (
                    <div
                      key={reel.id}
                      className={`flex flex-col justify-between rounded-lg border p-3.5 ${
                        equippedOnActive ? 'border-[#cfa052] bg-[#332418]' : 'border-[#4a3624] bg-[#291d14]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-base font-bold text-[#f6eedb]">{reel.name}</h3>
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                            style={{ backgroundColor: reel.bodyColor, boxShadow: `inset 0 0 0 2px ${reel.accentColor}` }}
                            aria-hidden="true"
                          />
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#cbbca1]">{reel.description}</p>
                        <div className="mt-2.5 flex flex-wrap gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[#a5cfa9]">
                          <span>+{reel.castDistBonus}m arremesso</span>
                          <span>·</span>
                          <span>+{reel.lineStrengthBonusKg}kg linha</span>
                          <span>·</span>
                          <span>+{reel.reelPowerBonus}x recolhe</span>
                        </div>
                      </div>
                      <div className="mt-3">
                        {equippedOnActive ? (
                          <button
                            disabled
                            className="h-9 w-full rounded-lg border border-[#5f4d32] bg-[#1e3326] text-xs font-semibold text-[#cbe0d0]"
                          >
                            Instalado no Molinete
                          </button>
                        ) : owned ? (
                          <button
                            onClick={() => activeMolineteId && onEquipReel(activeMolineteId, reel.id)}
                            disabled={!activeMolineteId}
                            className="h-9 w-full rounded-lg border border-[#cfa052] bg-[#3e2d1e] text-xs font-semibold text-[#f5eedf] hover:bg-[#4e3926] disabled:opacity-50"
                          >
                            Colocar no Molinete
                          </button>
                        ) : (
                          <button
                            onClick={() => onBuyReel(reel.id)}
                            disabled={!canAfford}
                            className={`h-9 w-full rounded-lg text-xs font-bold ${
                              canAfford
                                ? 'border border-[#e0b564] bg-[#b58333] text-[#1c130a] hover:bg-[#c9953e]'
                                : 'cursor-not-allowed border border-[#4a3726] bg-[#2b2017] text-[#8d7d67]'
                            }`}
                          >
                            Comprar · R$ {reel.price}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'iscas' && (
            <div>
              <p className="mb-3 rounded-lg border border-[#4f3a27] bg-[#2a1f16] px-3.5 py-2 text-xs text-[#d6c6aa]">
                Iscas naturais são exclusivas da Vara de Bambu. Molinetes usam apenas iscas artificiais.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {NATURAL_BAITS.map((bait) => {
                  const natId = bait.id as NaturalBaitId;
                  const qty = save.baitCounts[natId] ?? 0;
                  const hasBambu = save.ownedRods.includes('bambu');
                  const equipped = save.equippedBait === bait.id && save.equippedRod === 'bambu';
                  const canAfford = save.money >= bait.price;
                return (
                  <div
                    key={bait.id}
                    className={`flex flex-col justify-between rounded-lg border p-3.5 ${
                      equipped ? 'border-[#cfa052] bg-[#332418]' : 'border-[#4a3624] bg-[#291d14]'
                    }`}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-display text-base font-bold text-[#f6eedb]">{bait.name}</h3>
                        <span className="font-mono text-xs tabular-nums text-[#e0b25a]">
                          {qty} un.
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#cbbca1]">{bait.description}</p>
                      <p className="mt-1.5 text-[11px] text-[#9e9078]">Atrai: {bait.targetHint}</p>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() => onBuyNaturalBait(natId)}
                        disabled={!canAfford}
                        className={`h-9 flex-1 rounded-lg text-xs font-bold ${
                          canAfford
                            ? 'border border-[#e0b564] bg-[#b58333] text-[#1c130a] hover:bg-[#c9953e]'
                            : 'cursor-not-allowed border border-[#4a3726] bg-[#2b2017] text-[#8d7d67]'
                        }`}
                      >
                        +{bait.bundleQty} un · R$ {bait.price}
                      </button>
                      <button
                        onClick={() => onEquipBait(bait.id)}
                        disabled={equipped || qty <= 0 || !hasBambu}
                        className={`h-9 rounded-lg px-3.5 text-xs font-semibold ${
                          equipped
                            ? 'border border-[#5f4d32] bg-[#1e3326] text-[#cbe0d0]'
                            : qty > 0 && hasBambu
                            ? 'border border-[#cfa052]/70 bg-[#3e2d1e] text-[#f5eedf]'
                            : 'cursor-not-allowed border border-[#4a3726] bg-[#2b2017] text-[#7c6f5d]'
                        }`}
                      >
                        {equipped ? 'Em uso' : hasBambu ? 'Usar na Bambu' : 'Requer Bambu'}
                      </button>
                    </div>
                  </div>
                );
              })}
              </div>
            </div>
          )}

          {tab === 'artificiais' && (
            <div>
              <p className="mb-3 rounded-lg border border-[#4f3a27] bg-[#2a1f16] px-3.5 py-2 text-xs text-[#d6c6aa]">
                {hasMolinete
                  ? 'Molinetes aceitam apenas iscas artificiais (reutilizáveis). Arremesse, recolha devagar e use Dar Toque para atrair predadores.'
                  : 'Compre qualquer um dos 5 Molinetes na aba Varas para usar iscas artificiais.'}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {SHOP_LURES.map((lure) => {
                  const lureId = lure.id as ArtificialLureId;
                  const owned = save.ownedLures.includes(lureId);
                  const equipped = save.equippedBait === lureId;
                  const canAfford = save.money >= lure.price;
                  const depthLabel =
                    lure.lureDepth === 'superficie'
                      ? 'Superfície'
                      : lure.lureDepth === 'meia_agua'
                      ? 'Meia-água'
                      : 'Fundo';
                  return (
                    <div
                      key={lure.id}
                      className={`flex flex-col justify-between rounded-lg border p-3.5 ${
                        equipped ? 'border-[#cfa052] bg-[#332418]' : 'border-[#4a3624] bg-[#291d14]'
                      }`}
                    >
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-display text-base font-bold text-[#f6eedb]">{lure.name}</h3>
                          <span className="text-[11px] font-medium text-[#d8ab5e]">
                            {depthLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#cbbca1]">{lure.description}</p>
                        <p className="mt-1.5 text-[11px] text-[#9e9078]">Atrai: {lure.targetHint}</p>
                      </div>
                      <div className="mt-3">
                        {equipped ? (
                          <button
                            disabled
                            className="h-9 w-full rounded-lg border border-[#5f4d32] bg-[#1e3326] text-xs font-semibold text-[#cbe0d0]"
                          >
                            Equipada no Molinete
                          </button>
                        ) : owned ? (
                          <button
                            onClick={() => onEquipBait(lureId)}
                            disabled={!hasMolinete}
                            className="h-9 w-full rounded-lg border border-[#cfa052] bg-[#3e2d1e] text-xs font-semibold text-[#f5eedf] hover:bg-[#4e3926] disabled:opacity-50"
                          >
                            Usar no Molinete
                          </button>
                        ) : (
                          <button
                            onClick={() => onBuyLure(lureId)}
                            disabled={!canAfford}
                            className={`h-9 w-full rounded-lg text-xs font-bold ${
                              canAfford
                                ? 'border border-[#e0b564] bg-[#b58333] text-[#1c130a] hover:bg-[#c9953e]'
                                : 'cursor-not-allowed border border-[#4a3726] bg-[#2b2017] text-[#8d7d67]'
                            }`}
                          >
                            Comprar (reutilizável) · R$ {lure.price}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'barcos' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {BOATS.map((boat) => {
                const owned = save.ownedBoats.includes(boat.id);
                const equipped = save.equippedBoat === boat.id;
                const canAfford = save.money >= boat.price;
                return (
                  <div
                    key={boat.id}
                    className={`flex flex-col justify-between rounded-lg border p-4 ${
                      equipped ? 'border-[#cfa052] bg-[#332418]' : 'border-[#4a3624] bg-[#291d14]'
                    }`}
                  >
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#f6eedb]">{boat.name}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#cbbca1]">{boat.description}</p>
                      <div className="mt-3 font-mono text-[11px] tabular-nums text-[#e0d2b8]">
                        Velocidade máx. {Math.round(boat.maxSpeed * 3.6)} km/h
                      </div>
                    </div>
                    <div className="mt-4">
                      {equipped ? (
                        <button
                          disabled
                          className="h-10 w-full rounded-lg border border-[#5f4d32] bg-[#1e3326] text-xs font-semibold text-[#cbe0d0]"
                        >
                          No trapiche
                        </button>
                      ) : owned ? (
                        <button
                          onClick={() => onEquipBoat(boat.id)}
                          className="h-10 w-full rounded-lg border border-[#cfa052] bg-[#3e2d1e] text-xs font-semibold text-[#f5eedf] hover:bg-[#4e3926]"
                        >
                          Colocar na água
                        </button>
                      ) : (
                        <button
                          onClick={() => onBuyBoat(boat.id)}
                          disabled={!canAfford}
                          className={`h-10 w-full rounded-lg text-xs font-bold ${
                            canAfford
                              ? 'border border-[#e0b564] bg-[#b58333] text-[#1c130a] hover:bg-[#c9953e]'
                              : 'cursor-not-allowed border border-[#4a3726] bg-[#2b2017] text-[#8d7d67]'
                          }`}
                        >
                          Comprar · R$ {boat.price}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'vender' && (
            <div>
              {save.keepnet.length === 0 ? (
                <div className="rounded-lg border border-[#4a3624] bg-[#291d14] px-5 py-10 text-center">
                  <p className="font-display text-lg font-bold text-[#f0e5d1]">
                    Seu passaguá está vazio
                  </p>
                  <p className="mt-1 text-xs text-[#b8aa92]">
                    Pesque no rio ou na Lagoa Calma, guarde os peixes no passaguá e traga aqui para vender ao Seu Zé.
                  </p>
                </div>
              ) : (
                <>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#5f4731] bg-[#2d2015] px-4 py-2.5">
                    <div className="text-xs text-[#ded0b6]">
                      Seu Zé paga{' '}
                      <span className="font-mono text-sm font-bold tabular-nums text-[#e6b960]">
                        R$ {totalKeepnetValue}
                      </span>{' '}
                      por todos os {save.keepnet.length} peixe(s).
                    </div>
                    <button
                      onClick={onSellAllFish}
                      className="h-9 rounded-lg border border-[#e0b564] bg-[#b58333] px-4 text-xs font-bold text-[#1c130a] hover:bg-[#c9953e] active:scale-[0.98]"
                    >
                      Vender Todos (+R$ {totalKeepnetValue})
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {save.keepnet.map((fish) => (
                      <div
                        key={fish.uid}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[#4a3624] bg-[#291d14] px-3.5 py-3"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-display text-base font-bold text-[#f6eedb]">
                            {fish.name}
                          </div>
                          <div className="font-mono text-[11px] tabular-nums text-[#cbbca1]">
                            {fish.weightKg.toFixed(2)} kg · {fish.lengthCm} cm
                            {fish.usedBogaGrip ? ' · Boga Grip' : ''}
                          </div>
                        </div>
                        <button
                          onClick={() => onSellKeptFish(fish.uid)}
                          className="h-9 shrink-0 rounded-lg border border-[#e0b564] bg-[#b58333] px-3 text-xs font-bold text-[#1c130a] hover:bg-[#c9953e] active:scale-95 whitespace-nowrap"
                        >
                          Vender (+R$ {fish.value})
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

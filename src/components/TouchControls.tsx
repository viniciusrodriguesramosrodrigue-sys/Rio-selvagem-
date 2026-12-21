import React, { useRef, useState } from 'react';
import { Anchor, Armchair, ArrowUp, Minus, Plus, ScrollText, Store, Waves } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface TouchControlsProps {
  hud: HudSnapshot;
  hasBoat: boolean;
  hasRod: boolean;
  onMove: (x: number, y: number) => void;
  onActionDown: () => void;
  onActionUp: () => void;
  onTwitch: () => void;
  onPumpChange: (pumping: boolean) => void;
  onDragChange: (drag: number) => void;
  onToggleBoat: () => void;
  onToggleSit: () => void;
  onOpenShop: () => void;
  onOpenJao: () => void;
  hideToast?: boolean;
}

export function TouchControls({
  hud,
  hasBoat,
  hasRod,
  onMove,
  onActionDown,
  onActionUp,
  onTwitch,
  onPumpChange,
  onDragChange,
  onToggleBoat,
  onToggleSit,
  onOpenShop,
  onOpenJao,
  hideToast = false,
}: TouchControlsProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const radius = 38;

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > radius) {
      dx = (dx / d) * radius;
      dy = (dy / d) * radius;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / radius, -dy / radius);
  };

  const handleStickDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  if (hud.phase === 'inspecting') {
    return null;
  }

  const isFighting = hud.phase === 'fighting';
  const isBite = hud.phase === 'bite';
  const isCharging = hud.phase === 'charging';
  const isRetrieving = hud.phase === 'retrieving';
  const isWaiting = hud.phase === 'waiting' || hud.phase === 'nibble';
  const isBamboo = !hud.equippedRodIsSpinning;

  const mainLabel = !hasRod
    ? 'Sem vara'
    : isFighting
    ? hud.isLanding
      ? 'Trazendo!'
      : isBamboo
      ? 'Erguer Vara'
      : 'Puxar'
    : isBite
    ? 'Fisgar!'
    : isCharging
    ? 'Soltar'
    : isRetrieving
    ? 'Recolher'
    : isWaiting
    ? 'Recolher'
    : 'Lançar';

  const mainSubLabel = !hasRod
    ? 'Seu Zé'
    : isFighting
    ? isBamboo && !hud.isLanding
      ? 'Segure'
      : null
    : isBite || isCharging
    ? null
    : isRetrieving
    ? 'Segure'
    : isWaiting
    ? 'Toque'
    : 'Segure';

  const mainStyle = !hasRod
    ? 'bg-[#2a221b]/88 border-[#7a6850] text-[#b8aa92]'
    : isBite
    ? 'bg-[#c94127] border-[#ffd080] text-[#fff8ee] scale-105'
    : isFighting
    ? hud.isLanding
      ? 'bg-[#b58333] border-[#f4db96] text-[#1c130a]'
      : hud.lineTension > 0.82
      ? 'bg-[#a82d1f] border-[#ffb070] text-[#fff6ea]'
      : isBamboo
      ? 'bg-[#3d2b1a] border-[#e0b25a] text-[#faf2e1]'
      : 'bg-[#2c5e42] border-[#cfa052] text-[#f5eedf]'
    : isCharging
    ? 'bg-[#b37d2b] border-[#f2d68d] text-[#1c130a]'
    : isRetrieving
    ? 'bg-[#22453c] border-[#cfa052] text-[#f5eedf]'
    : 'bg-[#2d2015]/92 border-[#cfa052] text-[#f5ecd9]';

  const tensionColor =
    hud.lineTension > 0.84
      ? '#d93829'
      : hud.lineTension > 0.62
      ? '#d99a2b'
      : '#4ea36a';

  const attractPct = Math.round(Math.max(0, Math.min(1, hud.lureAttraction)) * 100);
  const tensionScale = Math.max(0.02, Math.min(1, hud.lineTension));
  const staminaScale = Math.max(0.02, Math.min(1, hud.fishStamina));
  const fightLabel = hud.isLanding
    ? 'Tirando da água!'
    : hud.isFishJumping
    ? 'Salto!'
    : hud.isHeadShaking
    ? 'Sacudindo!'
    : hud.isFishSurging
    ? 'Corrida forte'
    : 'Pausa';

  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      {/* TOP-CENTER: Compact Fight / Cast / Retrieve Gauge (KEEPS center rod & fish 100% unobstructed!) */}
      {(isFighting || isCharging || isRetrieving) && (
        <div className="fixed inset-x-0 top-14 flex justify-center px-4 sm:top-15">
          {isCharging && (
            <div className="w-52 rounded-lg border border-[#cfa052]/80 bg-[#1d150d]/92 px-3 py-1.5 shadow-lg">
              <div className="mb-1 flex justify-between text-[11px] font-semibold text-[#e6d5b5]">
                <span>Força do Arremesso</span>
                <span className="font-mono tabular-nums">{Math.round(hud.castPower * 100)}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#3a2a1c]">
                <div
                  className="h-full origin-left bg-[#d9a441]"
                  style={{ transform: `scaleX(${Math.max(0.02, hud.castPower)})` }}
                />
              </div>
            </div>
          )}

          {isRetrieving && (
            <div className="w-56 rounded-lg border border-[#cfa052]/75 bg-[#19150f]/92 px-3 py-1.5 shadow-xl">
              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#f0e5cf]">
                <span>Atração da Isca</span>
                <span className="font-mono tabular-nums text-[#d8ab5e]">
                  {hud.lureDistance.toFixed(1)} m
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full border border-[#4a3726] bg-[#2a1f16]">
                <div
                  className="h-full origin-left"
                  style={{
                    transform: `scaleX(${Math.max(0.02, attractPct / 100)})`,
                    backgroundColor: attractPct > 70 ? '#d9a441' : '#58a88b',
                  }}
                />
              </div>
            </div>
          )}

          {isFighting && (
            <div className="w-64 rounded-lg border border-[#cfa052]/75 bg-[#1b140e]/92 px-3.5 py-2 shadow-xl">
              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#f0e5cf]">
                <span>{fightLabel}</span>
                <span className="font-mono tabular-nums text-[#d8ab5e]">
                  {hud.fishDistance.toFixed(1)} m
                </span>
              </div>
              <div className="relative h-2.5 w-full overflow-hidden rounded-full border border-[#4a3726] bg-[#2a1f16]">
                <div
                  className="h-full origin-left"
                  style={{
                    transform: `scaleX(${tensionScale})`,
                    backgroundColor: tensionColor,
                  }}
                />
                <div className="absolute inset-y-0 right-[16%] w-[2px] bg-[#f5e6cf]/65" />
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] text-[#c8bda6]">
                <span className="font-mono tabular-nums">Linha {Math.round(hud.lineTension * 100)}%</span>
                <span className="font-mono tabular-nums">Energia {Math.round(hud.fishStamina * 100)}%</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#2e241b]">
                <div
                  className="h-full origin-left bg-[#6da38b]"
                  style={{ transform: `scaleX(${staminaScale})` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Contextual Buttons cleanly stacked ABOVE left joystick */}
      <div className="pointer-events-auto fixed bottom-32 left-4 flex flex-col items-start gap-2 sm:bottom-36 sm:left-6">
        {hud.nearShop && !hud.inBoat && (
          <button
            onClick={onOpenShop}
            className="flex h-11 items-center gap-2 rounded-lg border-2 border-[#e0b564] bg-[#362417]/95 px-3.5 text-xs font-bold text-[#faf2e1] shadow-lg active:scale-95 whitespace-nowrap"
          >
            <Store className="h-4 w-4 text-[#e6ba62]" />
            {hasRod ? 'Lojinha do Seu Zé' : 'Pegar vara com Seu Zé'}
          </button>
        )}
        {hud.nearJao && !hud.inBoat && (
          <button
            onClick={onOpenJao}
            className="flex h-11 items-center gap-2 rounded-lg border-2 border-[#e0b564] bg-[#2a2417]/95 px-3.5 text-xs font-bold text-[#faf2e1] shadow-lg active:scale-95 whitespace-nowrap"
          >
            <ScrollText className="h-4 w-4 text-[#e6ba62]" />
            Falar com Seu Jão
          </button>
        )}
        {(hud.nearPondBench || hud.sittingOnBench) && !hud.inBoat && hud.phase !== 'fighting' && (
          <button
            onClick={onToggleSit}
            className="flex h-11 items-center gap-2 rounded-lg border-2 border-[#cfa052]/85 bg-[#2a1f14]/95 px-3.5 text-xs font-bold text-[#faf2e1] shadow-lg active:scale-95 whitespace-nowrap"
          >
            <Armchair className="h-4 w-4 text-[#e6ba62]" />
            {hud.sittingOnBench ? 'Levantar' : 'Sentar no banco'}
          </button>
        )}
        {(hud.nearBoatDock || hud.inBoat) && hasBoat && (
          <button
            onClick={onToggleBoat}
            className="flex h-11 items-center gap-2 rounded-lg border border-[#cfa052]/80 bg-[#1c3329]/95 px-3.5 text-xs font-semibold text-[#f3ebdc] shadow-md active:scale-95 whitespace-nowrap"
          >
            <Anchor className="h-4 w-4 text-[#d8ab5e]" />
            {hud.inBoat ? 'Descer no Trapiche' : 'Embarcar'}
          </button>
        )}
        {hud.inBoat && hud.boatSpeedKmh > 0 && (
          <div className="px-1 font-mono text-xs font-semibold tabular-nums text-[#f3ebdc] drop-shadow">
            {hud.boatSpeedKmh} km/h
          </div>
        )}
      </div>

      {/* LEFT THUMB ZONE: Virtual Joystick */}
      <div className="pointer-events-auto fixed bottom-4 left-4 sm:bottom-5 sm:left-6">
        <div
          ref={padRef}
          onPointerDown={handleStickDown}
          onPointerMove={handleStickMove}
          onPointerUp={handleStickUp}
          onPointerCancel={handleStickUp}
          className="relative flex h-24 w-24 touch-none items-center justify-center rounded-full border-2 border-[#b89254]/55 bg-[#1b140d]/72 shadow-lg"
          aria-label="Controle de movimento"
        >
          <div className="absolute inset-2.5 rounded-full border border-[#cfa052]/25" />
          <div
            className="h-10 w-10 rounded-full border-2 border-[#2b1d11] bg-[#cfa052] shadow-md"
            style={{ transform: `translate3d(${knob.x}px, ${knob.y}px, 0)` }}
          />
        </div>
      </div>

      {/* CENTER-BOTTOM: Status Toast (only outside fight/charge/retrieve and when drawers are closed) */}
      {!isCharging && !isFighting && !isRetrieving && !hideToast && hud.statusMessage && (
        <div className="fixed inset-x-0 bottom-[56px] flex justify-center px-4 sm:bottom-[60px]">
          <div className="max-w-sm rounded-md bg-[#18120c]/88 px-3 py-1 text-center text-xs font-medium text-[#f2e8d4] shadow">
            {hud.statusMessage}
          </div>
        </div>
      )}

      {/* RIGHT THUMB ZONE: Clean bamboo-pole OR spinning-reel controls */}
      <div className="pointer-events-auto fixed bottom-4 right-4 flex items-end gap-2.5 sm:bottom-5 sm:right-6">
        {isRetrieving && (
          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              onTwitch();
            }}
            className="flex h-14 items-center gap-1.5 rounded-lg border-2 border-[#cfa052] bg-[#3a2819]/95 px-4 text-xs font-bold text-[#f7eedc] shadow-lg active:scale-95 active:bg-[#523923] whitespace-nowrap"
          >
            <Waves className="h-4 w-4 text-[#e0b25c]" />
            Dar Toque
          </button>
        )}

        {/* ONLY Molinete rods have reel Drag (Freio) + separate Pump button! */}
        {isFighting && !isBamboo && (
          <div className="flex flex-col items-center gap-2 pb-1">
            <div className="flex items-center gap-1 rounded-lg border border-[#b89254]/60 bg-[#1d150e]/92 p-1">
              <button
                onClick={() => onDragChange(hud.dragSetting - 0.1)}
                className="flex h-9 w-9 items-center justify-center rounded bg-[#36271a] text-[#f3ebdc] active:scale-90"
                aria-label="Diminuir freio"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <div className="w-12 text-center">
                <div className="text-[9px] leading-none text-[#bba987]">Freio</div>
                <div className="font-mono text-xs font-bold tabular-nums text-[#e6bd6b]">
                  {Math.round(hud.dragSetting * 100)}%
                </div>
              </div>
              <button
                onClick={() => onDragChange(hud.dragSetting + 0.1)}
                className="flex h-9 w-9 items-center justify-center rounded bg-[#36271a] text-[#f3ebdc] active:scale-90"
                aria-label="Aumentar freio"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                onPumpChange(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onPumpChange(false);
              }}
              onPointerCancel={() => onPumpChange(false)}
              onPointerLeave={() => onPumpChange(false)}
              className="flex h-11 w-28 touch-none items-center justify-center gap-1.5 rounded-lg border border-[#cfa052]/80 bg-[#3d2b1c]/95 text-xs font-bold text-[#f5ecd9] shadow-md active:bg-[#573d27]"
            >
              <ArrowUp className="h-4 w-4 text-[#e0b25c]" />
              Erguer Vara
            </button>
          </div>
        )}

        {/* Primary Action Circle (For Bambu fighting, this IS the big clean "Erguer Vara" button!) */}
        <button
          onPointerDown={(e) => {
            e.stopPropagation();
            onActionDown();
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onActionUp();
          }}
          onPointerCancel={onActionUp}
          onPointerLeave={isCharging || isFighting || isRetrieving ? onActionUp : undefined}
          className={`flex h-24 w-24 touch-none flex-col items-center justify-center rounded-full border-2 text-xs font-bold shadow-xl transition-transform duration-100 active:scale-95 ${mainStyle}`}
        >
          {isFighting && isBamboo && !hud.isLanding && (
            <ArrowUp className="mb-0.5 h-5 w-5 text-[#e6ba62]" />
          )}
          <span className="leading-tight text-center px-1">{mainLabel}</span>
          {mainSubLabel && (
            <span className="mt-0.5 text-[10px] font-medium opacity-80">{mainSubLabel}</span>
          )}
        </button>
      </div>
    </div>
  );
}

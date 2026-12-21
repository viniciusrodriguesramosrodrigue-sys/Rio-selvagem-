import { useEffect, useState } from 'react';

export interface XpGainEvent {
  seq: number;
  amount: number;
  leveledUpTo?: number;
}

interface XpFlyEffectProps {
  event: XpGainEvent | null;
  targetRef: React.RefObject<HTMLDivElement | null>;
  onImpact?: (leveledUpTo?: number) => void;
}

interface OrbVector {
  id: number;
  dx: number;
  dy: number;
  arcY: number;
  delay: number;
  size: number;
}

export function XpFlyEffect({ event, targetRef, onImpact }: XpFlyEffectProps) {
  const [active, setActive] = useState<{
    seq: number;
    amount: number;
    leveledUpTo?: number;
    startX: number;
    startY: number;
    orbs: OrbVector[];
  } | null>(null);

  useEffect(() => {
    if (!event || event.amount <= 0) return;

    const startX = window.innerWidth * 0.5;
    const startY = window.innerHeight * 0.52;
    const rect = targetRef.current?.getBoundingClientRect();
    const targetX = rect ? rect.left + rect.width * 0.65 : 150;
    const targetY = rect ? rect.top + rect.height * 0.5 : 26;

    const dx = targetX - startX;
    const dy = targetY - startY;

    const orbCount = Math.min(8, Math.max(5, Math.round(event.amount / 12) + 4));
    const orbs: OrbVector[] = Array.from({ length: orbCount }, (_, idx) => {
      const spreadX = (idx - (orbCount - 1) / 2) * 18;
      const spreadY = ((idx % 2) * 2 - 1) * 12;
      return {
        id: idx,
        dx: dx + spreadX * 0.12,
        dy: dy + spreadY * 0.12,
        arcY: -36 - (idx % 3) * 18,
        delay: idx * 55,
        size: idx === 0 ? 11 : 7 + (idx % 3) * 2,
      };
    });

    setActive({
      seq: event.seq,
      amount: event.amount,
      leveledUpTo: event.leveledUpTo,
      startX,
      startY,
      orbs,
    });

    const impactTimer = window.setTimeout(() => {
      onImpact?.(event.leveledUpTo);
    }, 680);

    const clearTimer = window.setTimeout(() => {
      setActive((cur) => (cur?.seq === event.seq ? null : cur));
    }, 1550);

    return () => {
      window.clearTimeout(impactTimer);
      window.clearTimeout(clearTimer);
    };
  }, [event, targetRef, onImpact]);

  if (!active) return null;

  return (
    <div key={active.seq} className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {/* Crisp central +XP badge rising briefly */}
      <div
        className="xp-pop-badge absolute flex items-center gap-1.5 rounded-full border border-[#8fd4a4]/85 bg-[#122619]/92 px-3.5 py-1 shadow-[0_0_24px_rgba(108,201,138,0.45)]"
        style={{
          left: `${active.startX}px`,
          top: `${active.startY - 36}px`,
          transform: 'translate(-50%, -50%)',
        }}
      >
        <span className="h-2 w-2 rounded-full bg-[#7ef0a2] shadow-[0_0_8px_#7ef0a2]" />
        <span className="font-mono text-base font-extrabold tabular-nums text-[#a6f0be]">
          +{active.amount} XP
        </span>
      </div>

      {/* Optional Level Up banner */}
      {active.leveledUpTo && (
        <div
          className="xp-levelup-banner absolute rounded-lg border-2 border-[#f2d085] bg-[#2a1d0f]/95 px-4 py-1.5 text-center shadow-[0_0_30px_rgba(242,208,133,0.45)]"
          style={{
            left: `${active.startX}px`,
            top: `${active.startY - 82}px`,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <span className="font-display text-lg font-bold text-[#fae09e]">
            Nível {active.leveledUpTo}!
          </span>
        </div>
      )}

      {/* Glowing XP orbs flying along curved path into the top-left XP bar */}
      {active.orbs.map((orb) => (
        <div
          key={orb.id}
          className="xp-fly-orb absolute rounded-full bg-[#7ef0a2]"
          style={
            {
              width: `${orb.size}px`,
              height: `${orb.size}px`,
              left: `${active.startX}px`,
              top: `${active.startY}px`,
              boxShadow: '0 0 12px 3px rgba(108, 201, 138, 0.78)',
              animationDelay: `${orb.delay}ms`,
              '--xp-dx': `${orb.dx}px`,
              '--xp-dy': `${orb.dy}px`,
              '--xp-arc': `${orb.arcY}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

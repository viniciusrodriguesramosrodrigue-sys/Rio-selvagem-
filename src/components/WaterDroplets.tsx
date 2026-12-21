import { useEffect, useState } from 'react';
import { PerformanceMode } from '../game/types';

interface WaterDrop {
  id: number;
  leftPct: number;
  topPct: number;
  size: number;
  fallPx: number;
  driftPx: number;
  durSec: number;
  stretch: number;
}

export interface SplashEvent {
  seq: number;
  intensity: number;
}

interface WaterDropletsProps {
  event: SplashEvent | null;
  performanceMode: PerformanceMode;
}

let nextDropId = 1;

export function WaterDroplets({ event, performanceMode }: WaterDropletsProps) {
  const [drops, setDrops] = useState<WaterDrop[]>([]);

  useEffect(() => {
    if (!event || performanceMode === 'economico') return;

    const isRealistic = performanceMode === 'alto';
    const baseCount = isRealistic ? 9 : 4;
    const count = Math.max(2, Math.round(baseCount * Math.min(1.6, Math.max(0.5, event.intensity))));
    const created: WaterDrop[] = [];

    for (let i = 0; i < count; i++) {
      // Cluster droplets organically toward edges & lower half so center stays readable
      const edgeBias = Math.random() < 0.65;
      const leftPct = edgeBias
        ? Math.random() < 0.5
          ? 4 + Math.random() * 28
          : 68 + Math.random() * 28
        : 18 + Math.random() * 64;
      const topPct = 6 + Math.random() * 68;
      const size = (isRealistic ? 7 : 6) + Math.random() * (isRealistic ? 14 : 9) * Math.min(1.3, event.intensity);
      const fallPx = 38 + Math.random() * (isRealistic ? 120 : 68);
      const driftPx = (Math.random() - 0.5) * 14;
      const durSec = 1.45 + Math.random() * (isRealistic ? 1.55 : 0.9);
      const stretch = 1.08 + Math.random() * 0.34;

      created.push({
        id: nextDropId++,
        leftPct,
        topPct,
        size,
        fallPx,
        driftPx,
        durSec,
        stretch,
      });
    }

    setDrops((prev) => [...prev.slice(isRealistic ? -18 : -8), ...created]);

    const cleanupMs = isRealistic ? 3200 : 2500;
    const timer = window.setTimeout(() => {
      const ids = new Set(created.map((d) => d.id));
      setDrops((prev) => prev.filter((d) => !ids.has(d.id)));
    }, cleanupMs);

    return () => window.clearTimeout(timer);
  }, [event, performanceMode]);

  if (performanceMode === 'economico' || drops.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden" aria-hidden="true">
      {drops.map((d) => (
        <span
          key={d.id}
          className="water-lens-drop absolute rounded-full"
          style={{
            left: `${d.leftPct}%`,
            top: `${d.topPct}%`,
            width: `${d.size}px`,
            height: `${d.size * d.stretch}px`,
            background:
              'radial-gradient(circle at 34% 28%, rgba(255,255,255,0.82) 0%, rgba(212,240,248,0.34) 36%, rgba(160,210,224,0.16) 68%, rgba(28,62,72,0.22) 100%)',
            border: '1px solid rgba(255,255,255,0.38)',
            boxShadow:
              'inset 0 -2px 3px rgba(255,255,255,0.4), inset 0 2px 3px rgba(20,54,64,0.22), 0 2px 4px rgba(0,0,0,0.16)',
            ['--drop-fall' as string]: `${d.fallPx}px`,
            ['--drop-drift' as string]: `${d.driftPx}px`,
            ['--drop-dur' as string]: `${d.durSec}s`,
          }}
        />
      ))}
    </div>
  );
}

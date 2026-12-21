import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { X } from 'lucide-react';
import { BAIT_BY_ID, FISH_SPECIES } from '../game/catalog';
import { buildFishModel, FishRig, updateFishSwim } from '../game/models/fishBuilder';
import { FishId, FishIndexEntry } from '../game/types';

interface FishIndexModalProps {
  fishIndex: Partial<Record<FishId, FishIndexEntry>>;
  onClose: () => void;
}

const ZONE_LABELS = {
  margem: 'Margem',
  meio: 'Meio do rio',
  fundo: 'Canal fundo',
  lagoa: 'Lagoa Calma',
};

const ACTIVITY_LABELS = {
  diurno: 'Ativo de dia',
  noturno: 'Ativo de noite',
  crepuscular: 'Fim de tarde e noite',
  ambos: 'Dia e noite',
};

export function FishIndexModal({ fishIndex, onClose }: FishIndexModalProps) {
  const [selectedId, setSelectedId] = useState<FishId>(FISH_SPECIES[0].id);
  const viewerRef = useRef<HTMLDivElement>(null);
  const fishRigRef = useRef<FishRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rotYRef = useRef(Math.PI * 0.42);
  const rotXRef = useRef(0);
  const velYRef = useRef(0);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const lastYRef = useRef(0);

  const selected = FISH_SPECIES.find((f) => f.id === selectedId) ?? FISH_SPECIES[0];
  const entry = fishIndex[selected.id];
  const discoveredCount = FISH_SPECIES.filter((f) => !!fishIndex[f.id]).length;

  useEffect(() => {
    const mount = viewerRef.current;
    if (!mount) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
    renderer.setSize(mount.clientWidth || 280, mount.clientHeight || 190);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    const camera = new THREE.PerspectiveCamera(
      40,
      (mount.clientWidth || 280) / Math.max(1, mount.clientHeight || 190),
      0.1,
      20
    );
    camera.position.set(0, 0.16, 2.25);

    const hemi = new THREE.HemisphereLight(0xe6f4f2, 0x4b3f30, 1.45);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff1cf, 2.35);
    key.position.set(2.5, 3, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x90d4dc, 1.25);
    rim.position.set(-2.5, 1.5, -2.5);
    scene.add(rim);

    let raf = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      if (!draggingRef.current) {
        if (Math.abs(velYRef.current) > 0.02) {
          rotYRef.current += velYRef.current * dt;
          velYRef.current = THREE.MathUtils.damp(velYRef.current, 0, 5.5, dt);
        } else {
          rotYRef.current += dt * 0.45;
        }
      }
      if (fishRigRef.current) {
        fishRigRef.current.root.rotation.set(rotXRef.current, rotYRef.current, 0);
        fishRigRef.current.root.position.y = Math.sin(t * 2.0) * 0.032;
        updateFishSwim(fishRigRef.current, t, 0.72);
      }
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 280;
      const h = mount.clientHeight || 190;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
      sceneRef.current = null;
      fishRigRef.current = null;
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (fishRigRef.current) {
      scene.remove(fishRigRef.current.root);
      fishRigRef.current = null;
    }
    const normScale = 1.28 / Math.max(0.55, selected.bodyLength);
    const rig = buildFishModel(selected, normScale, 4, false, 1.0);
    rig.root.rotation.set(rotXRef.current, rotYRef.current, 0);
    scene.add(rig.root);
    fishRigRef.current = rig;
  }, [selected]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 sm:p-5">
      <div className="flex h-full max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border-2 border-[#a87f3d] bg-[#211710] text-[#f3ebdc] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#4a3624] bg-[#2c1f15] px-5 py-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#f6eedb]">Índice de Peixes</h2>
            <p className="text-xs text-[#baa889]">
              Amazônia · {discoveredCount} de {FISH_SPECIES.length} espécies registradas
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#5f4731] bg-[#38281b] text-[#f0e5d1] hover:bg-[#493424]"
            aria-label="Fechar índice"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content split optimized for landscape mobile */}
        <div className="flex min-h-0 flex-1 flex-row">
          <div className="wood-scroll w-[40%] overflow-y-auto border-r border-[#443120] p-2.5 sm:w-[36%]">
            <div className="flex flex-col gap-1">
              {FISH_SPECIES.map((fish) => {
                const caught = fishIndex[fish.id];
                const active = fish.id === selected.id;
                return (
                  <button
                    key={fish.id}
                    onClick={() => setSelectedId(fish.id)}
                    className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-left transition ${
                      active
                        ? 'border border-[#cfa052] bg-[#3c2b1c] text-[#faf3e5]'
                        : 'border border-transparent text-[#c8bda6] hover:bg-[#2c2016]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className={`truncate text-sm font-semibold ${caught ? '' : 'opacity-80'}`}>
                        {fish.name}
                      </div>
                      <div className="truncate text-[11px] text-[#9e8e74]">
                        {caught ? `Recorde ${caught.bestWeightKg.toFixed(2)} kg` : 'Não pescado ainda'}
                      </div>
                    </div>
                    <span className="ml-2 shrink-0 font-mono text-xs tabular-nums text-[#d8ab5e]">
                      {caught ? `${caught.caughtCount}x` : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="wood-scroll flex flex-1 flex-col overflow-y-auto p-4">
            <div
              ref={viewerRef}
              onPointerDown={(e) => {
                draggingRef.current = true;
                lastXRef.current = e.clientX;
                lastYRef.current = e.clientY;
                velYRef.current = 0;
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!draggingRef.current) return;
                const dx = e.clientX - lastXRef.current;
                const dy = e.clientY - lastYRef.current;
                lastXRef.current = e.clientX;
                lastYRef.current = e.clientY;
                // Snappy fast rotation with momentum!
                const step = dx * 0.032;
                rotYRef.current += step;
                velYRef.current = step * 40;
                rotXRef.current = THREE.MathUtils.clamp(rotXRef.current + dy * 0.012, -0.5, 0.5);
              }}
              onPointerUp={() => {
                draggingRef.current = false;
              }}
              onPointerCancel={() => {
                draggingRef.current = false;
              }}
              className="relative h-44 w-full shrink-0 cursor-grab touch-none overflow-hidden rounded-lg border border-[#4a3926] bg-[#162822] active:cursor-grabbing sm:h-52"
            >
              <div className="pointer-events-none absolute bottom-2 right-2.5 text-[10px] text-[#c5d6cf]">
                Arraste rápido para girar 360°
              </div>
            </div>

            <div className="mt-3">
              <h3 className="font-display text-2xl font-bold text-[#f7f0e2]">{selected.name}</h3>
              <p className="text-xs italic text-[#b5a489]">{selected.scientificName}</p>
              <p className="mt-2 text-xs leading-relaxed text-[#dbd0bd]">{selected.description}</p>

              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-[#433120] pt-3 text-xs sm:grid-cols-3">
                <div>
                  <div className="text-[#9e8e74]">Iscas preferidas</div>
                  <div className="mt-0.5 font-semibold text-[#f0e5d1]">
                    {selected.preferredBaits.map((b) => BAIT_BY_ID[b].name).join(', ')}
                  </div>
                </div>
                <div>
                  <div className="text-[#9e8e74]">Onde encontrar</div>
                  <div className="mt-0.5 font-semibold text-[#f0e5d1]">
                    {selected.preferredZones.map((z) => ZONE_LABELS[z]).join(' · ')}
                  </div>
                </div>
                <div>
                  <div className="text-[#9e8e74]">Horário ativo</div>
                  <div className="mt-0.5 font-semibold text-[#e6c37a]">
                    {ACTIVITY_LABELS[selected.activityPeriod]}
                  </div>
                </div>
                <div>
                  <div className="text-[#9e8e74]">Faixa de peso</div>
                  <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#f0e5d1]">
                    {selected.minWeightKg} – {selected.maxWeightKg} kg
                  </div>
                </div>
                {entry && (
                  <>
                    <div>
                      <div className="text-[#9e8e74]">Seu recorde</div>
                      <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#e0b25a]">
                        {entry.bestWeightKg.toFixed(2)} kg · {entry.bestLengthCm} cm
                      </div>
                    </div>
                    <div>
                      <div className="text-[#9e8e74]">Total pescado</div>
                      <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#f0e5d1]">
                        {entry.caughtCount}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

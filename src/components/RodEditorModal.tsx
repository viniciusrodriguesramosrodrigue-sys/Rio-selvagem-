import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Check, Wrench, X } from 'lucide-react';
import { getEffectiveRodStats, REEL_BY_ID, REELS, ROD_BY_ID } from '../game/catalog';
import { buildRodModel, RodRig } from '../game/models/gearAndBoats';
import { ReelId, RodId } from '../game/types';

interface RodEditorModalProps {
  rodId: RodId;
  ownedReels: ReelId[];
  equippedReelId: ReelId | null;
  onSelectReel: (rodId: RodId, reelId: ReelId | null) => void;
  onClose: () => void;
}

export function RodEditorModal({
  rodId,
  ownedReels,
  equippedReelId,
  onSelectReel,
  onClose,
}: RodEditorModalProps) {
  const [showReelsPicker, setShowReelsPicker] = useState(false);
  const [reelHotspot, setReelHotspot] = useState<{ x: number; y: number; visible: boolean }>({
    x: 50,
    y: 55,
    visible: false,
  });

  const viewerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rigRef = useRef<RodRig | null>(null);
  const rotYRef = useRef(-0.48);
  const velYRef = useRef(0);
  const dragRef = useRef<{ active: boolean; moved: boolean; lastX: number; downX: number; downY: number }>({
    active: false,
    moved: false,
    lastX: 0,
    downX: 0,
    downY: 0,
  });

  const baseRod = ROD_BY_ID[rodId] ?? ROD_BY_ID.molinete_1;
  const stats = getEffectiveRodStats(rodId, equippedReelId);
  const currentReel = equippedReelId ? REEL_BY_ID[equippedReelId] : null;
  const ownedReelItems = REELS.filter((r) => ownedReels.includes(r.id));

  useEffect(() => {
    const mount = viewerRef.current;
    if (!mount) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
    renderer.setSize(mount.clientWidth || 320, mount.clientHeight || 220);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      40,
      (mount.clientWidth || 320) / Math.max(1, mount.clientHeight || 220),
      0.1,
      20
    );
    camera.position.set(0, 0.12, 2.35);
    cameraRef.current = camera;

    scene.add(new THREE.HemisphereLight(0xedf4ef, 0x4b3c2c, 1.5));
    const key = new THREE.DirectionalLight(0xfff0cc, 2.4);
    key.position.set(2.5, 3.0, 3.5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x8ecfd8, 1.25);
    rim.position.set(-2.5, 1.0, -2.5);
    scene.add(rim);

    const proj = new THREE.Vector3();
    let raf = 0;
    const clock = new THREE.Clock();
    let hotspotTick = 0;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      if (!dragRef.current.active) {
        if (Math.abs(velYRef.current) > 0.015) {
          rotYRef.current += velYRef.current * dt;
          velYRef.current = THREE.MathUtils.damp(velYRef.current, 0, 5.2, dt);
        } else {
          rotYRef.current += Math.sin(t * 0.45) * dt * 0.18;
        }
      }

      const rig = rigRef.current;
      if (rig) {
        rig.root.rotation.set(0.08, rotYRef.current, -1.16);
        rig.root.position.set(-0.62, -0.34 + Math.sin(t * 1.5) * 0.015, 0);
        if (rig.crankPivot && rig.bailPivot) {
          rig.crankPivot.rotation.x += dt * 1.2;
          rig.bailPivot.rotation.y += dt * 0.6;
        }
        rig.root.updateMatrixWorld(true);

        hotspotTick += dt;
        if (rig.reelGroup && hotspotTick >= 0.05) {
          hotspotTick = 0;
          proj.setFromMatrixPosition(rig.reelGroup.matrixWorld).project(camera);
          setReelHotspot({
            x: (proj.x * 0.5 + 0.5) * 100,
            y: (-proj.y * 0.5 + 0.5) * 100,
            visible: proj.z >= -1 && proj.z <= 1,
          });
        }
      }
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 320;
      const h = mount.clientHeight || 220;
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
      cameraRef.current = null;
      rigRef.current = null;
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current = null;
    }
    const rig = buildRodModel(rodId, 4, equippedReelId);
    // Compact miniature scale so handle, spinning reel, and full tip sit cleanly inside frame!
    rig.root.scale.setScalar(0.76);
    rig.root.rotation.set(0.08, rotYRef.current, -1.16);
    rig.root.position.set(-0.62, -0.34, 0);
    scene.add(rig.root);
    rigRef.current = rig;
  }, [rodId, equippedReelId]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      active: true,
      moved: false,
      lastX: e.clientX,
      downX: e.clientX,
      downY: e.clientY,
    };
    velYRef.current = 0;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    dragRef.current.lastX = e.clientX;
    if (Math.hypot(e.clientX - dragRef.current.downX, e.clientY - dragRef.current.downY) > 6) {
      dragRef.current.moved = true;
    }
    const step = dx * 0.022;
    rotYRef.current += step;
    velYRef.current = step * 34;
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasTap = dragRef.current.active && !dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasTap || !viewerRef.current || !cameraRef.current || !rigRef.current?.reelGroup) return;

    // Allow tapping directly on the 3D reel to open the reel swapper!
    const rect = viewerRef.current.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, cameraRef.current);
    const hits = raycaster.intersectObject(rigRef.current.reelGroup, true);
    if (hits.length > 0) {
      setShowReelsPicker(true);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-3 sm:p-5">
      <div className="flex h-full max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border-2 border-[#a87f3d] bg-[#211710] text-[#f3ebdc] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#4a3624] bg-[#2c1f15] px-4 py-2.5 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Wrench className="h-4 w-4 shrink-0 text-[#e0b25a]" />
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg font-bold text-[#f6eedb]">
                Editar Vara · {baseRod.name}
              </h2>
              <p className="truncate text-[11px] text-[#c7b38f]">
                Toque no carretel da vara para trocar de equipamento
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#5f4731] bg-[#38281b] text-[#f0e5d1] hover:bg-[#493424]"
            aria-label="Fechar editor da vara"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content split optimized for landscape mobile */}
        <div className="flex min-h-0 flex-1 flex-row gap-3 p-3 sm:p-4">
          {/* Miniature Interactive 3D Rod Viewer */}
          <div className="relative flex flex-1 flex-col overflow-hidden rounded-lg border border-[#59432b] bg-gradient-to-b from-[#172821] via-[#13201b] to-[#1a150f]">
            <div
              ref={viewerRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={() => {
                dragRef.current.active = false;
              }}
              className="relative h-full w-full cursor-grab touch-none active:cursor-grabbing"
            />

            {/* Floating hotspot pinned directly onto the 3D reel */}
            {reelHotspot.visible && (
              <button
                type="button"
                onClick={() => setShowReelsPicker((v) => !v)}
                style={{
                  left: `${Math.min(82, Math.max(18, reelHotspot.x))}%`,
                  top: `${Math.min(78, Math.max(20, reelHotspot.y))}%`,
                  transform: 'translate(-50%, 18px)',
                }}
                className={`absolute z-10 flex items-center gap-1.5 rounded-full border-2 px-2.5 py-1 text-[11px] font-bold shadow-lg transition active:scale-95 whitespace-nowrap ${
                  showReelsPicker
                    ? 'border-[#fff0be] bg-[#cfa052] text-[#1c130a]'
                    : 'border-[#e6ba62] bg-[#2a1d12]/95 text-[#faf2e1] hover:bg-[#3d2b1c]'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: currentReel ? currentReel.accentColor : baseRod.trimColor }}
                />
                Carretel
              </button>
            )}

            <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[10px] text-[#cfd8d2]/85">
              <span>Arraste para girar a vara</span>
              <span className="font-mono font-semibold text-[#e6ba62]">
                {currentReel ? currentReel.name : 'Carretel Original'}
              </span>
            </div>
          </div>

          {/* Right Panel: Live Stats OR "Seus Carretéis" selector */}
          <div className="wood-scroll flex w-[42%] shrink-0 flex-col gap-2.5 overflow-y-auto pr-0.5 sm:w-[38%]">
            {!showReelsPicker ? (
              <>
                <div className="rounded-lg border border-[#4a3624] bg-[#291d14] p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-[#bba582]">
                    Peça Instalada
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                      style={{ backgroundColor: currentReel ? currentReel.bodyColor : baseRod.reelColor }}
                    />
                    <span className="truncate font-display text-sm font-bold text-[#f6eedb]">
                      {currentReel ? currentReel.name : 'Carretel Original'}
                    </span>
                  </div>
                  <button
                    onClick={() => setShowReelsPicker(true)}
                    className="mt-2.5 h-9 w-full rounded-lg border border-[#e0b564] bg-[#b58333] text-xs font-bold text-[#1c130a] transition hover:bg-[#c9953e] active:scale-[0.98]"
                  >
                    Trocar Carretel
                  </button>
                </div>

                <div className="rounded-lg border border-[#4a3624] bg-[#291d14] p-3 text-xs">
                  <div className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-[#bba582]">
                    Desempenho Total
                  </div>
                  <div className="space-y-1.5 font-mono tabular-nums">
                    <div className="flex justify-between">
                      <span className="font-sans text-[#c7b89c]">Arremesso</span>
                      <span className="font-bold text-[#f5eedf]">{stats.maxCastDist} m</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-[#c7b89c]">Resistência</span>
                      <span className="font-bold text-[#f5eedf]">{stats.lineStrengthKg} kg</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-[#c7b89c]">Recolhimento</span>
                      <span className="font-bold text-[#e6ba62]">{stats.reelPower}x</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-[#c7b89c]">Suporta até</span>
                      <span className="font-bold text-[#9fd4b3]">{stats.maxCatchWeightKg} kg</span>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-bold text-[#f6eedb]">Seus Carretéis</span>
                  <button
                    onClick={() => setShowReelsPicker(false)}
                    className="rounded border border-[#5f4731] bg-[#362619] px-2 py-0.5 text-[10px] font-semibold text-[#e6d7bd]"
                  >
                    Resumo
                  </button>
                </div>

                {/* Factory original reel */}
                <button
                  onClick={() => onSelectReel(rodId, null)}
                  className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                    equippedReelId === null
                      ? 'border-[#e0b564] bg-[#402d1b] text-[#faf2e1]'
                      : 'border-[#4a3624] bg-[#2a1e15] text-[#ded2bc] hover:bg-[#38281c]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                        style={{ backgroundColor: baseRod.reelColor }}
                      />
                      <span className="truncate">Original da Vara</span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#baa788]">
                      Base · +{0} kg · +{0} m
                    </div>
                  </div>
                  {equippedReelId === null && <Check className="h-4 w-4 shrink-0 text-[#e6ba62]" />}
                </button>

                {ownedReelItems.map((reel) => {
                  const active = equippedReelId === reel.id;
                  return (
                    <button
                      key={reel.id}
                      onClick={() => onSelectReel(rodId, reel.id)}
                      className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                        active
                          ? 'border-[#e0b564] bg-[#233d32] text-[#faf2e1]'
                          : 'border-[#4a3624] bg-[#2a1e15] text-[#ded2bc] hover:bg-[#38281c]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                            style={{ backgroundColor: reel.bodyColor }}
                          />
                          <span className="truncate">{reel.name.replace('Carretel ', '')}</span>
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-[#a5cfa9]">
                          +{reel.reelPowerBonus}x · +{reel.lineStrengthBonusKg}kg · +{reel.castDistBonus}m
                        </div>
                      </div>
                      {active && <Check className="h-4 w-4 shrink-0 text-[#9fd4b3]" />}
                    </button>
                  );
                })}

                {ownedReelItems.length === 0 && (
                  <p className="rounded-lg border border-[#4a3624] bg-[#261b12] px-2.5 py-3 text-center text-[11px] leading-snug text-[#bfa986]">
                    Você ainda não comprou carretéis extras. Visite a aba{' '}
                    <span className="font-semibold text-[#e6ba62]">Carretéis</span> na Lojinha do Seu Zé.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

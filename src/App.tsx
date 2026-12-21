import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, LogOut, Maximize2, MessageCircle, Minimize2, Palette, SlidersHorizontal, Users, Volume2, VolumeX } from 'lucide-react';
import { AuthGateModal } from './components/AuthGateModal';
import { CatchModal } from './components/CatchModal';
import { FishIndexModal } from './components/FishIndexModal';
import { InventoryBar } from './components/InventoryBar';
import { PlayerAvatar } from './components/PlayerAvatar';
import { ProfileSetupModal } from './components/ProfileSetupModal';
import { RodEditorModal } from './components/RodEditorModal';
import { RoomChat } from './components/RoomChat';
import { RotatePrompt } from './components/RotatePrompt';
import { SettingsModal } from './components/SettingsModal';
import { SeuJaoModal } from './components/SeuJaoModal';
import { ShopModal, ShopTab } from './components/ShopModal';
import { TouchControls } from './components/TouchControls';
import { SplashEvent, WaterDroplets } from './components/WaterDroplets';
import { XpFlyEffect, XpGainEvent } from './components/XpFlyEffect';
import {
  BAIT_BY_ID,
  BOAT_BY_ID,
  KEEPNET_MAX_FISH,
  REEL_BY_ID,
  ROD_BY_ID,
  isArtificialLure,
  isNaturalBait,
  isSpinningRodId,
} from './game/catalog';
import {
  GameSession,
  logoutGameAccount,
  saveGameProfile,
  saveGameProgress,
} from './game/accountService';
import { FishingEngine } from './game/FishingEngine';
import { ChatMessage, MultiplayerClient, RoomStatusInfo } from './game/multiplayer';
import { getLevelFromTotalXp } from './game/progression';
import { QUEST_BY_ID } from './game/quests';
import { clearSave, loadSave, persistSave } from './game/storage';
import {
  ArtificialLureId,
  BaitId,
  BoatId,
  CatchResult,
  GameSettings,
  HudSnapshot,
  NaturalBaitId,
  PlayerProfile,
  ReelId,
  RodId,
  SaveData,
} from './game/types';

type ActiveModal = 'none' | 'index' | 'shop' | 'jao' | 'settings' | 'rod_editor';

const INITIAL_HUD: HudSnapshot = {
  phase: 'idle',
  castPower: 0,
  lineTension: 0,
  rodLoad: 0,
  fishStamina: 0,
  fishDistance: 0,
  lureDistance: 0,
  lureAttraction: 0,
  isArtificialActive: false,
  dragSetting: 0.55,
  isFishSurging: false,
  isFishJumping: false,
  isHeadShaking: false,
  isLanding: false,
  isReeling: false,
  equippedRodIsSpinning: false,
  inBoat: false,
  nearShop: false,
  nearJao: false,
  nearBoatDock: false,
  nearPondBench: false,
  sittingOnBench: false,
  currentZone: 'margem',
  fps: 60,
  statusMessage: '',
  boatSpeedKmh: 0,
  lineOut: 0,
  catchResult: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<FishingEngine | null>(null);
  const saveRef = useRef<SaveData>(loadSave());

  const [save, setSave] = useState<SaveData>(saveRef.current);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [started, setStarted] = useState(false);
  const [modal, setModal] = useState<ActiveModal>('none');
  const [editingRodId, setEditingRodId] = useState<RodId | null>(null);
  const [inventoryDrawerOpen, setInventoryDrawerOpen] = useState(false);
  const [shopInitialTab, setShopInitialTab] = useState<ShopTab>('varas');
  const [pendingCatch, setPendingCatch] = useState<CatchResult | null>(null);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [titleAudioActive, setTitleAudioActive] = useState(false);
  const [splashEvent, setSplashEvent] = useState<SplashEvent | null>(null);
  const splashSeqRef = useRef(0);

  // In-game Account, Profile & Skin state (works 100% in Capacitor APK & WebView)
  const [session, setSession] = useState<GameSession | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const sessionRef = useRef<GameSession | null>(null);
  const profileRef = useRef<PlayerProfile | null>(null);
  const cloudTimerRef = useRef<number | null>(null);

  // Animated XP gain effect state
  const xpBarRef = useRef<HTMLDivElement>(null);
  const xpSeqRef = useRef(0);
  const [xpEvent, setXpEvent] = useState<XpGainEvent | null>(null);
  const [xpPulse, setXpPulse] = useState(false);
  const xpPulseTimerRef = useRef<number | null>(null);

  // Real-time 5-player online room state
  const mpRef = useRef<MultiplayerClient | null>(null);
  const [roomStatus, setRoomStatus] = useState<RoomStatusInfo>({
    connected: false,
    roomName: '',
    count: 1,
    maxPlayers: 5,
    pingMs: 0,
  });
  const [roomToast, setRoomToast] = useState<string | null>(null);
  const roomToastTimerRef = useRef<number | null>(null);

  // Real-time room chat state
  const [chatOpen, setChatOpen] = useState(false);
  const chatOpenRef = useRef(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [unreadChat, setUnreadChat] = useState(0);
  useEffect(() => {
    chatOpenRef.current = chatOpen;
    if (chatOpen) setUnreadChat(0);
  }, [chatOpen]);

  const triggerXpAnimation = useCallback((amount: number, leveledUpTo?: number) => {
    if (amount <= 0) return;
    xpSeqRef.current += 1;
    setXpEvent({ seq: xpSeqRef.current, amount, leveledUpTo });
  }, []);

  const handleXpImpact = useCallback(() => {
    setXpPulse(false);
    requestAnimationFrame(() => setXpPulse(true));
    if (xpPulseTimerRef.current) window.clearTimeout(xpPulseTimerRef.current);
    xpPulseTimerRef.current = window.setTimeout(() => setXpPulse(false), 780);
  }, []);

  const scheduleCloudSave = useCallback((data: SaveData) => {
    const active = sessionRef.current;
    if (!active || !profileRef.current) return;
    if (cloudTimerRef.current) window.clearTimeout(cloudTimerRef.current);
    cloudTimerRef.current = window.setTimeout(() => {
      void saveGameProgress(active, data).catch(() => {
        // Offline / weak signal: localStorage already holds the latest snapshot
      });
    }, 1500);
  }, []);

  const commitSave = useCallback(
    (updater: (prev: SaveData) => SaveData, syncCloud = true) => {
      const next = updater(saveRef.current);
      saveRef.current = next;
      persistSave(next);
      setSave(next);
      if (syncCloud) {
        scheduleCloudSave(next);
      }
    },
    [scheduleCloudSave]
  );

  // Activate an authenticated in-game account session and restore saved profile + progress
  const handleAuthenticated = useCallback((nextSession: GameSession) => {
    sessionRef.current = nextSession;
    setSession(nextSession);
    profileRef.current = nextSession.profile;
    setProfile(nextSession.profile);
    if (nextSession.profile) {
      engineRef.current?.applyPlayerSkin(nextSession.profile.skin);
    }
    if (nextSession.save) {
      const merged: SaveData = {
        ...nextSession.save,
        settings: saveRef.current.settings,
      };
      saveRef.current = merged;
      persistSave(merged);
      setSave(merged);
      engineRef.current?.swapRod(
        merged.equippedRod,
        merged.equippedRod ? merged.rodReels[merged.equippedRod] ?? null : null
      );
      engineRef.current?.setBait(merged.equippedBait);
      engineRef.current?.setEquippedBoat(merged.equippedBoat);
    } else if (nextSession.profile) {
      void saveGameProgress(nextSession, saveRef.current).catch(() => {});
    }
  }, []);

  useEffect(() => {
    return () => {
      if (cloudTimerRef.current) window.clearTimeout(cloudTimerRef.current);
      if (xpPulseTimerRef.current) window.clearTimeout(xpPulseTimerRef.current);
      if (roomToastTimerRef.current) window.clearTimeout(roomToastTimerRef.current);
      mpRef.current?.disconnect();
    };
  }, []);

  const [isFullscreen, setIsFullscreen] = useState(false);

  const requestImmersiveFullscreen = useCallback(async () => {
    try {
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (!document.fullscreenElement) {
        if (el.requestFullscreen) {
          await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions).catch(async () => {
            await el.requestFullscreen().catch(() => {});
          });
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      }
      const scr = screen as unknown as { orientation?: { lock?: (o: string) => Promise<void> } };
      if (scr.orientation?.lock) {
        await scr.orientation.lock('landscape').catch(() => {});
      }
    } catch {
      // Ignore if blocked by OS/APK WebView
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    await requestImmersiveFullscreen();
  }, [requestImmersiveFullscreen]);

  // Track fullscreen state and try entering immersive fullscreen on first touch tap on phones
  useEffect(() => {
    const syncFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    syncFs();

    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    const onFirstTouch = () => {
      if (!document.fullscreenElement) {
        void requestImmersiveFullscreen();
      }
    };
    if (isTouch) {
      window.addEventListener('pointerdown', onFirstTouch, { once: true, passive: true });
    }
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
      window.removeEventListener('pointerdown', onFirstTouch);
    };
  }, [requestImmersiveFullscreen]);

  // Detect portrait orientation on narrow/mobile screens
  useEffect(() => {
    const check = () => {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 768;
      setIsPortraitMobile(portrait);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  // Mount Three.js engine once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new FishingEngine(mount, saveRef.current.settings, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onWaterSplash: (intensity: number) => {
        splashSeqRef.current += 1;
        setSplashEvent({ seq: splashSeqRef.current, intensity });
      },
      onConsumeBait: (baitId: BaitId) => {
        // Artificial lures are reusable and never consumed
        if (!isNaturalBait(baitId)) return true;
        const cur = saveRef.current.baitCounts[baitId] ?? 0;
        if (cur <= 0) {
          return false;
        }
        commitSave((prev) => ({
          ...prev,
          baitCounts: {
            ...prev.baitCounts,
            [baitId]: Math.max(0, (prev.baitCounts[baitId] ?? 0) - 1),
          },
        }));
        return true;
      },
      onFishCaught: (result: CatchResult) => {
        let isNewSpecies = false;
        let isNewRecord = false;
        let leveledUpTo: number | undefined;
        const xpGained = Math.max(0, result.xpGained ?? 0);
        const questCtx = engineRef.current?.getQuestContext() ?? { isNight: false, zone: 'margem' as const };
        commitSave((prev) => {
          const existing = prev.fishIndex[result.fish.id];
          isNewSpecies = !existing;
          isNewRecord = !existing || result.weightKg > existing.bestWeightKg;

          const prevLvl = getLevelFromTotalXp(prev.xp).level;
          const nextXp = prev.xp + xpGained;
          const nextLvl = getLevelFromTotalXp(nextXp).level;
          if (nextLvl > prevLvl) leveledUpTo = nextLvl;

          let nextQuestProgress = prev.activeQuestProgress;
          if (prev.activeQuestId) {
            const q = QUEST_BY_ID[prev.activeQuestId];
            if (q && nextQuestProgress < q.target) {
              if (q.type === 'catch_any') nextQuestProgress += 1;
              else if (q.type === 'catch_species' && result.fish.id === q.fishId) nextQuestProgress += 1;
              else if (q.type === 'catch_zone' && questCtx.zone === q.zone) nextQuestProgress += 1;
              else if (q.type === 'catch_night' && questCtx.isNight) nextQuestProgress += 1;
              else if (q.type === 'catch_weight' && result.weightKg >= (q.minWeightKg ?? 0)) nextQuestProgress += 1;
              else if (q.type === 'reach_level') nextQuestProgress = Math.min(q.target, nextLvl);
              nextQuestProgress = Math.min(q.target, nextQuestProgress);
            }
          }

          return {
            ...prev,
            totalCaught: prev.totalCaught + 1,
            xp: nextXp,
            activeQuestProgress: nextQuestProgress,
            fishIndex: {
              ...prev.fishIndex,
              [result.fish.id]: {
                caughtCount: (existing?.caughtCount ?? 0) + 1,
                bestWeightKg: Math.max(existing?.bestWeightKg ?? 0, result.weightKg),
                bestLengthCm: Math.max(existing?.bestLengthCm ?? 0, result.lengthCm),
                firstCaughtAt: existing?.firstCaughtAt ?? Date.now(),
              },
            },
          };
        });
        setPendingCatch({ ...result, isNewSpecies, isNewRecord, xpGained, leveledUpTo });
        if (xpGained > 0) {
          triggerXpAnimation(xpGained, leveledUpTo);
        }
        mpRef.current?.sendCatch(result.fish.name, result.weightKg);
      },
    });

    const initRod = saveRef.current.equippedRod;
    engine.swapRod(initRod, initRod ? saveRef.current.rodReels[initRod] ?? null : null);
    engine.setBait(saveRef.current.equippedBait);
    engine.setEquippedBoat(saveRef.current.equippedBoat);
    if (profileRef.current) {
      engine.applyPlayerSkin(profileRef.current.skin);
    }
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [commitSave, triggerXpAnimation]);

  // Pause engine only when a full-screen modal is open (keep live during 3D catch inspection so player can rotate the fish!)
  useEffect(() => {
    engineRef.current?.setModalPaused(modal !== 'none');
    if (modal !== 'none' || (hud.phase !== 'idle' && hud.phase !== 'lost')) {
      setInventoryDrawerOpen(false);
    }
  }, [modal, hud.phase]);

  const connectOnlineRoom = useCallback((activeProfile: PlayerProfile) => {
    if (!mpRef.current) {
      mpRef.current = new MultiplayerClient({
        onStatus: (status) => setRoomStatus(status),
        onInitPlayers: (players) => {
          engineRef.current?.clearRemotePlayers();
          for (let i = 0; i < players.length; i++) {
            engineRef.current?.upsertRemotePlayer(players[i]);
          }
        },
        onPlayerJoined: (p) => {
          engineRef.current?.upsertRemotePlayer(p);
        },
        onPlayerState: (delta) => {
          engineRef.current?.updateRemotePlayerState(delta);
        },
        onPlayerLeft: (id) => {
          engineRef.current?.removeRemotePlayer(id);
        },
        onRoomCatch: ({ name, fishName, weightKg }) => {
          const text = `${name} pescou ${fishName} (${weightKg.toFixed(1)} kg)`;
          setRoomToast(text);
          if (roomToastTimerRef.current) window.clearTimeout(roomToastTimerRef.current);
          roomToastTimerRef.current = window.setTimeout(() => setRoomToast(null), 4200);
          const sysMsg: ChatMessage = {
            msgId: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            senderId: 'system',
            senderUid: 'system',
            senderName: 'Sala',
            senderLevel: 0,
            text: `🎣 ${text}`,
            ts: Date.now(),
            isSystem: true,
          };
          setChatMessages((prev) => [...prev.slice(-59), sysMsg]);
        },
        onChatMessage: (msg) => {
          setChatMessages((prev) => {
            if (prev.some((m) => m.msgId === msg.msgId)) return prev;
            return [...prev.slice(-59), msg];
          });
          if (!chatOpenRef.current) {
            setUnreadChat((n) => Math.min(99, n + 1));
          }
        },
        getLocalState: () => engineRef.current?.getNetworkState() ?? null,
      });
    }
    const lvl = getLevelFromTotalXp(saveRef.current.xp).level;
    mpRef.current.connect(activeProfile, lvl);
  }, []);

  const handleStart = async () => {
    if (!session || !profile) return;
    setStarted(true);
    engineRef.current?.startGame();
    connectOnlineRoom(profile);
    if (window.matchMedia('(pointer: coarse)').matches) {
      await requestImmersiveFullscreen();
    }
  };

  const handleSaveProfile = async (nextProfile: PlayerProfile) => {
    const active = sessionRef.current;
    if (!active) return;
    await saveGameProfile(active, nextProfile);
    if (!profile) {
      await saveGameProgress(active, saveRef.current).catch(() => {});
    }
    const updatedSession: GameSession = { ...active, profile: nextProfile };
    sessionRef.current = updatedSession;
    setSession(updatedSession);
    profileRef.current = nextProfile;
    setProfile(nextProfile);
    setEditingProfile(false);
    engineRef.current?.applyPlayerSkin(nextProfile.skin);
    const lvl = getLevelFromTotalXp(saveRef.current.xp).level;
    mpRef.current?.updateProfile(nextProfile, lvl);
  };

  const handleLogout = async () => {
    setStarted(false);
    setEditingProfile(false);
    setChatOpen(false);
    setChatMessages([]);
    setUnreadChat(0);
    mpRef.current?.disconnect();
    engineRef.current?.clearRemotePlayers();
    if (cloudTimerRef.current) window.clearTimeout(cloudTimerRef.current);
    const fresh = clearSave();
    saveRef.current = fresh;
    setSave(fresh);
    setPendingCatch(null);
    engineRef.current?.swapRod(fresh.equippedRod, null);
    engineRef.current?.setBait(fresh.equippedBait);
    engineRef.current?.setEquippedBoat(null);
    logoutGameAccount();
    sessionRef.current = null;
    profileRef.current = null;
    setSession(null);
    setProfile(null);
  };

  const handleOpenShop = (tab: ShopTab = 'varas') => {
    setShopInitialTab(tab);
    setModal('shop');
  };

  const handleKeepCatch = () => {
    if (pendingCatch && saveRef.current.keepnet.length < KEEPNET_MAX_FISH) {
      const kept = {
        uid: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        fishId: pendingCatch.fish.id,
        name: pendingCatch.fish.name,
        weightKg: pendingCatch.weightKg,
        lengthCm: pendingCatch.lengthCm,
        value: pendingCatch.value,
        caughtAt: Date.now(),
        usedBogaGrip: pendingCatch.usedBogaGrip,
      };
      commitSave((prev) => ({
        ...prev,
        keepnet: [kept, ...prev.keepnet],
      }));
    }
    setPendingCatch(null);
    engineRef.current?.finishInspect();
  };

  const handleReleaseCatch = () => {
    setPendingCatch(null);
    engineRef.current?.finishInspect();
  };

  const handleSellKeptFish = (uid: string) => {
    commitSave((prev) => {
      const target = prev.keepnet.find((f) => f.uid === uid);
      if (!target) return prev;
      return {
        ...prev,
        money: prev.money + target.value,
        keepnet: prev.keepnet.filter((f) => f.uid !== uid),
      };
    });
  };

  const handleSellAllFish = () => {
    commitSave((prev) => {
      if (prev.keepnet.length === 0) return prev;
      const total = prev.keepnet.reduce((s, f) => s + f.value, 0);
      return {
        ...prev,
        money: prev.money + total,
        keepnet: [],
      };
    });
  };

  const getFirstOwnedNaturalBait = (counts: Record<NaturalBaitId, number>): NaturalBaitId => {
    const order: NaturalBaitId[] = ['minhoca', 'fruta', 'carne', 'figado', 'peixe_vivo'];
    return order.find((b) => (counts[b] ?? 0) > 0) ?? 'minhoca';
  };

  const handleBuyRod = (id: RodId) => {
    const rod = ROD_BY_ID[id];
    if (!rod || save.money < rod.price || save.ownedRods.includes(id)) return;
    let nextBait = saveRef.current.equippedBait;
    if (rod.isSpinning && !isArtificialLure(nextBait) && saveRef.current.ownedLures.length > 0) {
      nextBait = saveRef.current.ownedLures[0];
    } else if (!rod.isSpinning && isArtificialLure(nextBait)) {
      nextBait = getFirstOwnedNaturalBait(saveRef.current.baitCounts);
    }
    commitSave((prev) => ({
      ...prev,
      money: prev.money - rod.price,
      ownedRods: [...prev.ownedRods, id],
      equippedRod: id,
      equippedBait: nextBait,
    }));
    engineRef.current?.swapRod(id, saveRef.current.rodReels[id] ?? null);
    engineRef.current?.setBait(nextBait);
  };

  const handleEquipRod = (id: RodId) => {
    if (!save.ownedRods.includes(id)) return;
    const rod = ROD_BY_ID[id];
    let nextBait = saveRef.current.equippedBait;
    if (rod?.isSpinning && !isArtificialLure(nextBait) && saveRef.current.ownedLures.length > 0) {
      // Molinete strictly uses artificial lures — auto-select first owned lure!
      nextBait = saveRef.current.ownedLures[0];
    } else if (!rod?.isSpinning && isArtificialLure(nextBait)) {
      // Bambu strictly uses natural baits — auto-select first owned natural bait!
      nextBait = getFirstOwnedNaturalBait(saveRef.current.baitCounts);
    }
    commitSave((prev) => ({ ...prev, equippedRod: id, equippedBait: nextBait }));
    engineRef.current?.swapRod(id, saveRef.current.rodReels[id] ?? null);
    engineRef.current?.setBait(nextBait);
  };

  const handleBuyReel = (id: ReelId) => {
    const reel = REEL_BY_ID[id];
    if (!reel || save.money < reel.price || save.ownedReels.includes(id)) return;
    const activeMolinete = isSpinningRodId(save.equippedRod)
      ? save.equippedRod
      : save.ownedRods.find((r) => isSpinningRodId(r)) ?? null;
    commitSave((prev) => ({
      ...prev,
      money: prev.money - reel.price,
      ownedReels: [...prev.ownedReels, id],
      rodReels: activeMolinete ? { ...prev.rodReels, [activeMolinete]: id } : prev.rodReels,
    }));
    if (activeMolinete && saveRef.current.equippedRod === activeMolinete) {
      engineRef.current?.swapRod(activeMolinete, id);
    }
  };

  const handleEquipReel = (rodId: RodId, reelId: ReelId | null) => {
    if (reelId && !save.ownedReels.includes(reelId)) return;
    commitSave((prev) => {
      const nextMap = { ...prev.rodReels };
      if (reelId) nextMap[rodId] = reelId;
      else delete nextMap[rodId];
      return { ...prev, rodReels: nextMap };
    });
    if (saveRef.current.equippedRod === rodId) {
      engineRef.current?.swapRod(rodId, reelId);
    }
  };

  const handleOpenRodEditor = (rodId: RodId) => {
    setEditingRodId(rodId);
    setModal('rod_editor');
  };

  const handleBuyNaturalBait = (id: NaturalBaitId) => {
    const bait = BAIT_BY_ID[id];
    if (!bait || save.money < bait.price) return;
    const isUsingBambu = save.equippedRod === 'bambu';
    const prevNaturalEmpty =
      isUsingBambu &&
      isNaturalBait(save.equippedBait) &&
      (save.baitCounts[save.equippedBait] ?? 0) <= 0;
    commitSave((prev) => ({
      ...prev,
      money: prev.money - bait.price,
      baitCounts: { ...prev.baitCounts, [id]: (prev.baitCounts[id] ?? 0) + bait.bundleQty },
      equippedBait: prevNaturalEmpty ? id : prev.equippedBait,
    }));
    if (prevNaturalEmpty) {
      engineRef.current?.setBait(id);
    }
  };

  const getStrongestMolinete = (owned: RodId[]): RodId | undefined =>
    owned
      .filter((r) => isSpinningRodId(r))
      .sort((a, b) => (ROD_BY_ID[b]?.maxCatchWeightKg ?? 0) - (ROD_BY_ID[a]?.maxCatchWeightKg ?? 0))[0];

  const handleBuyLure = (id: ArtificialLureId) => {
    const lure = BAIT_BY_ID[id];
    if (!lure || lure.exclusive || save.money < lure.price || save.ownedLures.includes(id)) return;
    const bestMolinete = getStrongestMolinete(save.ownedRods);
    commitSave((prev) => ({
      ...prev,
      money: prev.money - lure.price,
      ownedLures: [...prev.ownedLures, id],
      equippedRod: bestMolinete ?? prev.equippedRod,
      equippedBait: bestMolinete ? id : prev.equippedBait,
    }));
    if (bestMolinete) {
      engineRef.current?.swapRod(bestMolinete, saveRef.current.rodReels[bestMolinete] ?? null);
      engineRef.current?.setBait(id);
    }
  };

  const handleEquipBait = (id: BaitId) => {
    if (isNaturalBait(id)) {
      if ((save.baitCounts[id] ?? 0) <= 0) return;
      // Natural baits strictly belong on Vara de Bambu (NOT Molinete!)
      const hasBambu = save.ownedRods.includes('bambu');
      if (isSpinningRodId(save.equippedRod) && !hasBambu) {
        return;
      }
      const nextRod = hasBambu ? 'bambu' : save.equippedRod;
      commitSave((prev) => ({ ...prev, equippedRod: nextRod, equippedBait: id }));
      if (nextRod !== save.equippedRod) {
        engineRef.current?.swapRod(nextRod, null);
      }
      engineRef.current?.setBait(id);
      return;
    }
    // Artificial lure requires owning the lure and at least one Molinete
    const bestMolinete = getStrongestMolinete(save.ownedRods);
    if (!save.ownedLures.includes(id) || !bestMolinete) return;
    const nextRod = isSpinningRodId(save.equippedRod) ? save.equippedRod! : bestMolinete;
    commitSave((prev) => ({
      ...prev,
      equippedRod: nextRod,
      equippedBait: id,
    }));
    engineRef.current?.swapRod(nextRod, saveRef.current.rodReels[nextRod] ?? null);
    engineRef.current?.setBait(id);
  };

  const handleBuyBoat = (id: BoatId) => {
    const boat = BOAT_BY_ID[id];
    if (!boat || save.money < boat.price || save.ownedBoats.includes(id)) return;
    commitSave((prev) => ({
      ...prev,
      money: prev.money - boat.price,
      ownedBoats: [...prev.ownedBoats, id],
      equippedBoat: id,
    }));
    engineRef.current?.setEquippedBoat(id);
  };

  const handleEquipBoat = (id: BoatId) => {
    if (!save.ownedBoats.includes(id)) return;
    commitSave((prev) => ({ ...prev, equippedBoat: id }));
    engineRef.current?.setEquippedBoat(id);
  };

  const handleSettingsChange = (next: GameSettings) => {
    commitSave((prev) => ({ ...prev, settings: next }), false);
    engineRef.current?.applySettings(next);
  };

  const handleResetSave = () => {
    const fresh = clearSave();
    saveRef.current = fresh;
    setSave(fresh);
    setPendingCatch(null);
    engineRef.current?.swapRod(fresh.equippedRod, null);
    engineRef.current?.setBait(fresh.equippedBait);
    engineRef.current?.setEquippedBoat(null);
    engineRef.current?.applySettings(fresh.settings);
    setModal('none');
  };

  const handleAcceptQuest = (questId: string) => {
    const q = QUEST_BY_ID[questId];
    if (!q || save.completedQuestIds.includes(questId)) return;
    const lvl = getLevelFromTotalXp(save.xp).level;
    commitSave((prev) => ({
      ...prev,
      activeQuestId: questId,
      activeQuestProgress: q.type === 'reach_level' ? Math.min(q.target, lvl) : 0,
    }));
  };

  const handleAbandonQuest = () => {
    commitSave((prev) => ({
      ...prev,
      activeQuestId: null,
      activeQuestProgress: 0,
    }));
  };

  const handleClaimQuest = (questId: string) => {
    const q = QUEST_BY_ID[questId];
    if (!q || save.completedQuestIds.includes(questId) || save.activeQuestId !== questId) return;
    const lvl = getLevelFromTotalXp(save.xp).level;
    const ready = q.type === 'reach_level' ? lvl >= q.target : save.activeQuestProgress >= q.target;
    if (!ready) return;

    let leveledUpTo: number | undefined;
    commitSave((prev) => {
      const prevLvl = getLevelFromTotalXp(prev.xp).level;
      const nextXp = prev.xp + q.reward.xp;
      const nextLvl = getLevelFromTotalXp(nextXp).level;
      if (nextLvl > prevLvl) leveledUpTo = nextLvl;
      const ownedRods =
        q.reward.rodId && !prev.ownedRods.includes(q.reward.rodId)
          ? [...prev.ownedRods, q.reward.rodId]
          : prev.ownedRods;
      const ownedLures =
        q.reward.lureId && !prev.ownedLures.includes(q.reward.lureId)
          ? [...prev.ownedLures, q.reward.lureId]
          : prev.ownedLures;
      return {
        ...prev,
        money: prev.money + q.reward.money,
        xp: nextXp,
        ownedRods,
        ownedLures,
        completedQuestIds: [...prev.completedQuestIds, questId],
        activeQuestId: null,
        activeQuestProgress: 0,
      };
    });
    if (q.reward.xp > 0) {
      triggerXpAnimation(q.reward.xp, leveledUpTo);
    }
  };

  const levelInfo = getLevelFromTotalXp(save.xp);
  const activeQuest = save.activeQuestId ? QUEST_BY_ID[save.activeQuestId] ?? null : null;
  const activeQuestProg = activeQuest
    ? activeQuest.type === 'reach_level'
      ? Math.min(activeQuest.target, levelInfo.level)
      : Math.min(activeQuest.target, save.activeQuestProgress)
    : 0;
  const activeQuestReady = !!activeQuest && activeQuestProg >= activeQuest.target;

  const equippedBaitObj = BAIT_BY_ID[save.equippedBait];
  const equippedRodObj = save.equippedRod ? ROD_BY_ID[save.equippedRod] : null;
  const isLureEquipped = isArtificialLure(save.equippedBait);
  const baitQty = isNaturalBait(save.equippedBait) ? save.baitCounts[save.equippedBait] ?? 0 : 0;

  const isSoundOn = save.settings.soundVolume > 0 || save.settings.waterVolume > 0;
  const handleToggleTitleSound = () => {
    if (!titleAudioActive && isSoundOn) {
      engineRef.current?.unlockAmbientAudio();
      setTitleAudioActive(true);
      return;
    }
    if (isSoundOn) {
      const next: GameSettings = { ...save.settings, soundVolume: 0, waterVolume: 0 };
      handleSettingsChange(next);
      setTitleAudioActive(false);
    } else {
      const next: GameSettings = { ...save.settings, soundVolume: 0.7, waterVolume: 0.55 };
      handleSettingsChange(next);
      engineRef.current?.unlockAmbientAudio();
      setTitleAudioActive(true);
    }
  };

  const showAuthGate = !session;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0f1c15]">
      {/* Isolated Full-Viewport 3D WebGL Canvas */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* Realistic sliding water droplets overlay (active in Equilibrado & Alto modes) */}
      {started && (
        <WaterDroplets event={splashEvent} performanceMode={save.settings.performanceMode} />
      )}

      {/* Title Screen over live Amazon river scene — compact, zero overlap, safe-area aware */}
      {!started && (
        <div className="allow-scroll fixed inset-0 z-30 flex flex-col justify-between overflow-y-auto overflow-x-hidden bg-gradient-to-t from-[#0b1510]/82 via-[#0b1510]/22 to-[#0b1510]/52 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-3">
          {/* Top Row: organized account chip on left + Tela cheia & Som on right */}
          <div className="flex shrink-0 items-center justify-between gap-2">
            {session && profile ? (
              <div className="flex items-center gap-2 rounded-lg border border-[#a87f3d]/55 bg-[#1c150e]/88 p-1 pr-1.5 text-left text-xs text-[#f3ebdc] shadow-md">
                <PlayerAvatar skin={profile.skin} size={30} className="shrink-0 rounded-md" />
                <div className="min-w-0 max-w-[115px] leading-tight sm:max-w-[150px]">
                  <div className="truncate text-[11px] font-bold text-[#faf2e1]">
                    {profile.displayName}
                  </div>
                  <div className="font-mono text-[10px] font-bold text-[#8fd4a4]">
                    Nv. {levelInfo.level}
                  </div>
                </div>
                <div className="ml-0.5 flex items-center gap-1 border-l border-[#4a3624] pl-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingProfile(true)}
                    className="flex h-7 items-center gap-1 rounded-md border border-[#7d6340] bg-[#2e2217] px-2 text-[10px] font-semibold text-[#f3ebdc] hover:bg-[#3f2f20]"
                    title="Editar Skin"
                  >
                    <Palette className="h-3 w-3 text-[#e6ba62]" />
                    <span>Skin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="flex h-7 w-7 items-center justify-center rounded-md border border-[#5c4630] bg-[#241a12] text-[#cbbca1] hover:bg-[#36271b]"
                    title="Sair da conta"
                    aria-label="Sair da conta"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div />
            )}

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#a87f3d]/55 bg-[#1c150e]/85 px-2.5 text-[11px] font-semibold text-[#f3ebdc] shadow-md transition hover:bg-[#2c2015] active:scale-95 sm:h-9 sm:px-3 sm:text-xs"
                aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                title="Tela cheia"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5 text-[#d8ab5e]" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5 text-[#d8ab5e]" />
                )}
                <span className="hidden sm:inline">{isFullscreen ? 'Sair' : 'Tela cheia'}</span>
              </button>
              <button
                type="button"
                onClick={handleToggleTitleSound}
                className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#a87f3d]/55 bg-[#1c150e]/85 px-2.5 text-[11px] font-semibold text-[#f3ebdc] shadow-md transition hover:bg-[#2c2015] active:scale-95 sm:h-9 sm:px-3 sm:text-xs"
                aria-label={isSoundOn && titleAudioActive ? 'Desligar som' : 'Ligar som'}
              >
                {isSoundOn && titleAudioActive ? (
                  <>
                    <Volume2 className="h-3.5 w-3.5 text-[#d8ab5e] sm:h-4 sm:w-4" />
                    Som
                  </>
                ) : (
                  <>
                    <VolumeX className="h-3.5 w-3.5 text-[#c2b293] sm:h-4 sm:w-4" />
                    Som
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Center Row: Side-by-side compact layout in landscape so every button fits on Redmi 13C / APKs! */}
          {showAuthGate ? (
            <div className="my-auto flex w-full flex-col items-center justify-center gap-2 py-1 [@media(orientation:landscape)]:flex-row [@media(orientation:landscape)]:gap-5 sm:flex-row sm:gap-8">
              <div className="flex flex-col items-center text-center [@media(orientation:landscape)]:max-w-[210px] [@media(orientation:landscape)]:items-start [@media(orientation:landscape)]:text-left sm:max-w-[260px] sm:items-start sm:text-left">
                <h1 className="font-display text-3xl font-bold leading-none tracking-tight text-[#faf2e1] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)] sm:text-5xl">
                  Rio Selvagem
                </h1>
                <p className="mt-1 text-[11px] font-medium text-[#e5dcc9] drop-shadow sm:mt-1.5 sm:text-xs">
                  Pesca 3D em Primeira Pessoa na Amazônia
                </p>
              </div>
              <div className="flex w-full max-w-[330px] justify-center sm:max-w-[360px]">
                <AuthGateModal onAuthenticated={handleAuthenticated} />
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center px-2 text-center">
              <h1 className="font-display text-4xl font-bold tracking-tight text-[#faf2e1] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)] sm:text-6xl">
                Rio Selvagem
              </h1>
              <p className="mt-1 text-xs font-medium text-[#e5dcc9] drop-shadow sm:mt-1.5 sm:text-sm">
                Pesca 3D em Primeira Pessoa na Amazônia
              </p>

              {profile ? (
                <button
                  onClick={handleStart}
                  className="mt-5 h-12 rounded-lg border-2 border-[#ebd08e] bg-[#b58333] px-10 text-base font-bold text-[#1b1209] shadow-xl transition hover:bg-[#c8943d] active:scale-95"
                >
                  Jogar
                </button>
              ) : null}
            </div>
          )}

          {/* Bottom Row: Version tag left + smaller compact updates card right */}
          <div className="flex shrink-0 items-end justify-between gap-3">
            <span className="pointer-events-none font-mono text-[10px] font-medium tracking-wide text-[#d9ccb2]/85 drop-shadow sm:text-[11px]">
              v1.0.0 beta
            </span>

            {session && profile && (
              <div className="pointer-events-none max-w-[210px] rounded-lg border border-[#a87f3d]/42 bg-[#1c150e]/80 px-2.5 py-1.5 text-left shadow-md sm:max-w-[235px]">
                <p className="text-[9px] font-bold uppercase tracking-wider text-[#e6ba62]">
                  Próximas atualizações
                </p>
                <p className="mt-0.5 text-[10px] leading-tight text-[#e8dcc6]">
                  Novos lagos e rios : Novas varas : Novas iscas naturais e artificiais : Novos peixes
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Slim Single-Row Landscape HUD Top Bar (never clips Ajustes on narrow phones!) */}
      {started && (
        <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))] pb-1 sm:px-5 sm:py-2.5">
          {/* Left: Money + Level/XP + FPS (+ rod/bait on wide screens only, since InventoryBar shows them below!) */}
          <div className="pointer-events-auto flex min-w-0 flex-col items-start gap-1">
            <div className="flex max-w-full items-center gap-2 rounded-lg border border-[#a87f3d]/55 bg-[#1c150e]/85 px-2.5 py-1.5 text-xs text-[#f2e8d4] shadow-md sm:gap-2.5 sm:px-3">
              <span className="font-mono text-xs font-bold tabular-nums text-[#e6ba62] whitespace-nowrap sm:text-sm">
                R$ {save.money}
              </span>
              <span className="text-[#7e6a4e]" aria-hidden="true">·</span>
              <div
                ref={xpBarRef}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-0.5 py-0.5 transition ${
                  xpPulse ? 'xp-bar-pulse bg-[#20452b]/70' : ''
                }`}
              >
                <span className="font-mono text-[11px] font-bold tabular-nums text-[#98d8ab] sm:text-xs">
                  Nv. {levelInfo.level}
                </span>
                <div
                  className="h-2 w-12 overflow-hidden rounded-full bg-[#36291d] sm:w-16"
                  title={levelInfo.isMax ? 'Nível máximo' : `${levelInfo.currentXp}/${levelInfo.nextLevelXp} XP`}
                >
                  <div
                    className="h-full origin-left bg-gradient-to-r from-[#57b878] to-[#8cf0a9] transition-transform duration-700 ease-out"
                    style={{ transform: `scaleX(${Math.max(0.03, levelInfo.progress)})` }}
                  />
                </div>
              </div>
              <span className="hidden text-[#7e6a4e] lg:inline" aria-hidden="true">·</span>
              <span className="hidden whitespace-nowrap text-[#e6dac3] lg:inline">
                {equippedRodObj ? equippedRodObj.name : 'Sem vara'}
              </span>
              <span className="hidden text-[#7e6a4e] xl:inline" aria-hidden="true">·</span>
              <span className="hidden whitespace-nowrap font-medium text-[#ded2bc] xl:inline">
                {equippedBaitObj.name}{' '}
                {!isLureEquipped && (
                  <span className="font-mono tabular-nums text-[#d8ab5e]">({baitQty})</span>
                )}
              </span>
              {save.settings.showFps && (
                <>
                  <span className="text-[#7e6a4e]" aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[#8fd19e] whitespace-nowrap sm:text-xs">
                    {hud.fps} FPS
                  </span>
                </>
              )}
            </div>

            {/* Compact Online Server Room & Ping row */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center gap-1.5 rounded-md border border-[#5f8f6e]/55 bg-[#122117]/82 px-2 py-0.5 text-[10px] font-medium text-[#d7efe0] shadow">
                <Users className="h-3 w-3 text-[#7ee09b]" />
                <span>{roomStatus.connected ? roomStatus.roomName : 'Conectando...'}</span>
                {roomStatus.connected && (
                  <>
                    <span className="text-[#5e7c67]">·</span>
                    <span className="font-mono font-bold tabular-nums text-[#98e8b0]">
                      {roomStatus.count}/{roomStatus.maxPlayers}
                    </span>
                    {roomStatus.pingMs > 0 && (
                      <>
                        <span className="text-[#5e7c67]">·</span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            roomStatus.pingMs < 90
                              ? 'text-[#7ee09b]'
                              : roomStatus.pingMs < 180
                              ? 'text-[#f2d085]'
                              : 'text-[#f08b78]'
                          }`}
                        >
                          {roomStatus.pingMs} ms
                        </span>
                      </>
                    )}
                  </>
                )}
              </div>

              {activeQuest && (
                <div className="rounded-md border border-[#a87f3d]/45 bg-[#1c150e]/82 px-2 py-0.5 text-[10px] font-medium text-[#eadec6] shadow">
                  <span className="font-bold text-[#e6ba62]">Seu Jão #{activeQuest.index}:</span>{' '}
                  {activeQuest.title}{' '}
                  <span
                    className={`ml-1 font-mono font-bold tabular-nums ${
                      activeQuestReady ? 'text-[#8fd4a4]' : 'text-[#f2d085]'
                    }`}
                  >
                    {activeQuestReady ? 'Pronta!' : `${activeQuestProg}/${activeQuest.target}`}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right: Compact single-line action buttons (Chat + Índice + Ajustes, ALWAYS fully visible!) */}
          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0 sm:gap-2">
            <button
              type="button"
              onClick={() => setChatOpen((v) => !v)}
              className={`relative flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold shadow-md whitespace-nowrap transition sm:h-10 sm:gap-1.5 sm:px-3 ${
                chatOpen
                  ? 'border-[#e0b564] bg-[#362619] text-[#fae09e]'
                  : 'border-[#a87f3d]/55 bg-[#1c150e]/85 text-[#f3ebdc] hover:bg-[#2c2015]'
              }`}
              aria-label="Abrir chat da sala"
            >
              <MessageCircle className="h-4 w-4 text-[#7ee09b]" />
              <span className="hidden md:inline">Chat</span>
              {unreadChat > 0 && !chatOpen && (
                <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#e65539] px-1 font-mono text-[9px] font-bold text-white shadow">
                  {unreadChat > 9 ? '9+' : unreadChat}
                </span>
              )}
            </button>
            <button
              onClick={() => setModal('index')}
              className="flex h-9 items-center gap-1 rounded-lg border border-[#a87f3d]/55 bg-[#1c150e]/85 px-2.5 text-xs font-semibold text-[#f3ebdc] shadow-md hover:bg-[#2c2015] whitespace-nowrap sm:h-10 sm:gap-1.5 sm:px-3"
            >
              <BookOpen className="h-4 w-4 text-[#d8ab5e]" />
              <span className="hidden sm:inline">Índice</span>
            </button>
            <button
              onClick={() => setModal('settings')}
              className="flex h-9 items-center gap-1 rounded-lg border border-[#a87f3d]/55 bg-[#1c150e]/85 px-2.5 text-xs font-semibold text-[#f3ebdc] shadow-md hover:bg-[#2c2015] whitespace-nowrap sm:h-10 sm:gap-1.5 sm:px-3"
              aria-label="Abrir ajustes"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#d8ab5e]" />
              <span className="hidden sm:inline">Ajustes</span>
            </button>
          </div>
        </header>
      )}

      {/* Real-time 5-player Room Chat drawer */}
      {started && chatOpen && modal === 'none' && (
        <RoomChat
          roomName={roomStatus.roomName || 'Amazônia'}
          connected={roomStatus.connected}
          myUid={session?.uid ?? ''}
          messages={chatMessages}
          onSend={(text) => mpRef.current?.sendChat(text) ?? false}
          onClose={() => setChatOpen(false)}
        />
      )}

      {/* Brief live catch notice from other players in the same 5-player room */}
      {started && roomToast && !chatOpen && (
        <div className="pointer-events-none fixed top-16 left-1/2 z-30 -translate-x-1/2 rounded-full border border-[#8fd4a4]/65 bg-[#132419]/90 px-3.5 py-1 text-[11px] font-semibold text-[#d9f7e2] shadow-lg">
          {roomToast}
        </div>
      )}

      {/* Landscape Thumb Controls */}
      {started && modal === 'none' && !pendingCatch && (
        <TouchControls
          hud={hud}
          hasBoat={save.equippedBoat !== null}
          hasRod={save.equippedRod !== null}
          onMove={(x, y) => engineRef.current?.setMoveInput(x, y)}
          onActionDown={() => engineRef.current?.handleMainActionDown()}
          onActionUp={() => engineRef.current?.handleMainActionUp()}
          onTwitch={() => engineRef.current?.triggerLureTwitch()}
          onPumpChange={(p) => engineRef.current?.setPumping(p)}
          onDragChange={(d) => engineRef.current?.setDragSetting(d)}
          onToggleBoat={() => engineRef.current?.toggleBoat()}
          onToggleSit={() => engineRef.current?.toggleBenchSit()}
          onOpenShop={() => handleOpenShop('varas')}
          onOpenJao={() => setModal('jao')}
          hideToast={inventoryDrawerOpen}
        />
      )}

      {/* Compact Bottom Inventory / Passaguá Dock (always visible whenever ready to cast!) */}
      {started && modal === 'none' && !pendingCatch && (hud.phase === 'idle' || hud.phase === 'lost') && (
        <InventoryBar
          save={save}
          onEquipRod={handleEquipRod}
          onEquipBait={handleEquipBait}
          onOpenRodEditor={handleOpenRodEditor}
          onDrawerChange={setInventoryDrawerOpen}
        />
      )}

      {/* Modals */}
      {modal === 'index' && (
        <FishIndexModal fishIndex={save.fishIndex} onClose={() => setModal('none')} />
      )}
      {modal === 'rod_editor' && editingRodId && (
        <RodEditorModal
          rodId={editingRodId}
          ownedReels={save.ownedReels}
          equippedReelId={save.rodReels[editingRodId] ?? null}
          onSelectReel={handleEquipReel}
          onClose={() => setModal('none')}
        />
      )}
      {modal === 'shop' && (
        <ShopModal
          save={save}
          initialTab={shopInitialTab}
          onBuyRod={handleBuyRod}
          onEquipRod={handleEquipRod}
          onBuyReel={handleBuyReel}
          onEquipReel={handleEquipReel}
          onBuyNaturalBait={handleBuyNaturalBait}
          onBuyLure={handleBuyLure}
          onEquipBait={handleEquipBait}
          onBuyBoat={handleBuyBoat}
          onEquipBoat={handleEquipBoat}
          onSellKeptFish={handleSellKeptFish}
          onSellAllFish={handleSellAllFish}
          onClose={() => setModal('none')}
        />
      )}
      {modal === 'jao' && (
        <SeuJaoModal
          save={save}
          onAcceptQuest={handleAcceptQuest}
          onClaimQuest={handleClaimQuest}
          onAbandonQuest={handleAbandonQuest}
          onClose={() => setModal('none')}
        />
      )}
      {modal === 'settings' && (
        <SettingsModal
          settings={save.settings}
          onChange={handleSettingsChange}
          onResetSave={handleResetSave}
          onClose={() => setModal('none')}
        />
      )}
      {pendingCatch && (
        <CatchModal
          result={pendingCatch}
          keepnetCount={save.keepnet.length}
          onKeep={handleKeepCatch}
          onRelease={handleReleaseCatch}
        />
      )}

      {/* Flying XP orb animation straight into the top-left XP bar */}
      {started && (
        <XpFlyEffect event={xpEvent} targetRef={xpBarRef} onImpact={handleXpImpact} />
      )}

      {/* Mandatory Profile & Skin setup after creating/signing into account (first time) or when editing */}
      {session && (!profile || editingProfile) && (
        <ProfileSetupModal
          uid={session.uid}
          initialProfile={profile}
          defaultDisplayName={session.username}
          isEditing={Boolean(profile)}
          onSave={handleSaveProfile}
          onCancel={profile ? () => setEditingProfile(false) : undefined}
        />
      )}

      {/* Enforce landscape play on upright phones */}
      {isPortraitMobile && <RotatePrompt />}
    </div>
  );
}

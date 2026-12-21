import { PlayerProfile, PlayerSkin } from './types';

export interface RemotePlayerData {
  id: string;
  uid: string;
  name: string;
  level: number;
  skin: PlayerSkin;
  x: number;
  y: number;
  z: number;
  yaw: number;
  rodId: string | null;
  phase: string;
  bx: number;
  by: number;
  bz: number;
  inBoat: boolean;
  sitting: boolean;
}

export interface RemotePlayerStateDelta {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  rodId: string | null;
  phase: string;
  bx: number;
  by: number;
  bz: number;
  inBoat: boolean;
  sitting: boolean;
}

export interface RoomStatusInfo {
  connected: boolean;
  roomName: string;
  count: number;
  maxPlayers: number;
  pingMs: number;
}

export interface ChatMessage {
  msgId: string;
  senderId: string;
  senderUid: string;
  senderName: string;
  senderLevel: number;
  text: string;
  ts: number;
  isSystem?: boolean;
}

export interface MultiplayerCallbacks {
  onStatus: (status: RoomStatusInfo) => void;
  onInitPlayers: (players: RemotePlayerData[]) => void;
  onPlayerJoined: (player: RemotePlayerData) => void;
  onPlayerState: (delta: RemotePlayerStateDelta) => void;
  onPlayerLeft: (id: string) => void;
  onRoomCatch: (notice: { name: string; fishName: string; weightKg: number }) => void;
  onChatMessage: (msg: ChatMessage) => void;
  getLocalState: () => Omit<RemotePlayerStateDelta, 'id'> | null;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private cb: MultiplayerCallbacks;
  private profile: PlayerProfile | null = null;
  private level = 1;
  private closedByUser = false;
  private reconnectTimer: number | null = null;
  private stateTimer: number | null = null;
  private pingTimer: number | null = null;
  private reconnectAttempt = 0;
  private lastSentSig = '';
  private lastHeartbeat = 0;
  private status: RoomStatusInfo = {
    connected: false,
    roomName: '',
    count: 1,
    maxPlayers: 5,
    pingMs: 0,
  };

  constructor(cb: MultiplayerCallbacks) {
    this.cb = cb;
  }

  public connect(profile: PlayerProfile, level: number): void {
    this.profile = profile;
    this.level = level;
    this.closedByUser = false;
    this.openSocket();
  }

  public updateProfile(profile: PlayerProfile, level: number): void {
    this.profile = profile;
    this.level = level;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({
        type: 'profile',
        name: profile.displayName,
        level,
        skin: profile.skin,
      });
    }
  }

  public sendCatch(fishName: string, weightKg: number): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({
        type: 'catch',
        fishName,
        weightKg,
      });
    }
  }

  public sendChat(text: string): boolean {
    const clean = text.trim().slice(0, 160);
    if (!clean || !this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.send({
      type: 'chat',
      text: clean,
    });
    return true;
  }

  public disconnect(): void {
    this.closedByUser = true;
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.status = { connected: false, roomName: '', count: 1, maxPlayers: 5, pingMs: 0 };
    this.cb.onStatus({ ...this.status });
  }

  private clearTimers(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.stateTimer !== null) {
      window.clearInterval(this.stateTimer);
      this.stateTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch {
        // ignore closed race
      }
    }
  }

  private openSocket(): void {
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    const configured = ((import.meta.env.VITE_SERVER_URL as string | undefined) ?? '').trim().replace(/\/+$/, '');
    let url: string;
    if (configured) {
      const wsBase = configured.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
      url = `${wsBase}/ws`;
    } else {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      url = `${proto}//${window.location.host}/ws`;
    }

    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = socket;

    socket.onopen = () => {
      this.reconnectAttempt = 0;
      const local = this.cb.getLocalState();
      if (this.profile) {
        this.send({
          type: 'join',
          uid: this.profile.uid,
          name: this.profile.displayName,
          level: this.level,
          skin: this.profile.skin,
          ...(local ?? {}),
        });
      }
      // Measure real live RTT ping every 3 seconds
      this.send({ type: 'ping', t: performance.now() });
      this.pingTimer = window.setInterval(() => {
        this.send({ type: 'ping', t: performance.now() });
      }, 3000);

      // Stream lightweight position/rod/bobber deltas at 10 Hz (zero waste when standing still!)
      this.stateTimer = window.setInterval(() => {
        const s = this.cb.getLocalState();
        if (!s) return;
        const sig = `${s.x.toFixed(2)},${s.y.toFixed(2)},${s.z.toFixed(2)},${s.yaw.toFixed(2)},${s.rodId ?? ''},${s.phase},${s.bx.toFixed(1)},${s.bz.toFixed(1)},${s.inBoat ? 1 : 0},${s.sitting ? 1 : 0}`;
        const now = performance.now();
        if (sig === this.lastSentSig && now - this.lastHeartbeat < 1500) return;
        this.lastSentSig = sig;
        this.lastHeartbeat = now;
        this.send({
          type: 'state',
          x: Math.round(s.x * 100) / 100,
          y: Math.round(s.y * 100) / 100,
          z: Math.round(s.z * 100) / 100,
          yaw: Math.round(s.yaw * 100) / 100,
          rodId: s.rodId,
          phase: s.phase,
          bx: Math.round(s.bx * 10) / 10,
          by: Math.round(s.by * 10) / 10,
          bz: Math.round(s.bz * 10) / 10,
          inBoat: s.inBoat,
          sitting: s.sitting,
        });
      }, 100);
    };

    socket.onmessage = (evt) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'pong': {
          const sentAt = typeof msg.t === 'number' ? msg.t : performance.now();
          const rtt = Math.max(1, Math.round(performance.now() - sentAt));
          this.status = { ...this.status, pingMs: rtt };
          this.cb.onStatus({ ...this.status });
          break;
        }
        case 'room:init': {
          this.status = {
            connected: true,
            roomName: typeof msg.roomName === 'string' ? msg.roomName : 'Amazônia #1',
            count: typeof msg.roomCount === 'number' ? msg.roomCount : 1,
            maxPlayers: typeof msg.maxPlayers === 'number' ? msg.maxPlayers : 5,
            pingMs: this.status.pingMs,
          };
          this.cb.onStatus({ ...this.status });
          this.cb.onInitPlayers(Array.isArray(msg.players) ? (msg.players as RemotePlayerData[]) : []);
          break;
        }
        case 'player:joined': {
          if (typeof msg.roomCount === 'number') {
            this.status = { ...this.status, count: msg.roomCount };
            this.cb.onStatus({ ...this.status });
          }
          if (msg.player && typeof msg.player === 'object') {
            this.cb.onPlayerJoined(msg.player as RemotePlayerData);
          }
          break;
        }
        case 'player:state': {
          this.cb.onPlayerState(msg as unknown as RemotePlayerStateDelta);
          break;
        }
        case 'player:left': {
          if (typeof msg.roomCount === 'number') {
            this.status = { ...this.status, count: msg.roomCount };
            this.cb.onStatus({ ...this.status });
          }
          if (typeof msg.id === 'string') {
            this.cb.onPlayerLeft(msg.id);
          }
          break;
        }
        case 'room:catch': {
          if (typeof msg.name === 'string' && typeof msg.fishName === 'string') {
            this.cb.onRoomCatch({
              name: msg.name,
              fishName: msg.fishName,
              weightKg: typeof msg.weightKg === 'number' ? msg.weightKg : 0,
            });
          }
          break;
        }
        case 'room:chat': {
          if (typeof msg.text === 'string' && typeof msg.senderName === 'string') {
            this.cb.onChatMessage({
              msgId: typeof msg.msgId === 'string' ? msg.msgId : `${Date.now()}`,
              senderId: typeof msg.senderId === 'string' ? msg.senderId : '',
              senderUid: typeof msg.senderUid === 'string' ? msg.senderUid : '',
              senderName: msg.senderName,
              senderLevel: typeof msg.senderLevel === 'number' ? msg.senderLevel : 1,
              text: msg.text,
              ts: typeof msg.ts === 'number' ? msg.ts : Date.now(),
            });
          }
          break;
        }
      }
    };

    socket.onclose = () => {
      this.clearTimers();
      this.status = { ...this.status, connected: false };
      this.cb.onStatus({ ...this.status });
      if (!this.closedByUser) {
        this.scheduleReconnect();
      }
    };

    socket.onerror = () => {
      // onclose handles reconnect
    };
  }

  private scheduleReconnect(): void {
    if (this.closedByUser || this.reconnectTimer !== null) return;
    const delay = Math.min(8000, 1200 * Math.pow(1.6, this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }
}

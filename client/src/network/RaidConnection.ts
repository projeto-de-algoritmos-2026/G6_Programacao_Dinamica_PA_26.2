import { Client, type Room } from 'colyseus.js';
import type { ClientMessages, RaidJoinOptions, ServerMessages } from '@spritebreach/shared';

export const DEFAULT_SERVER_URL = 'ws://localhost:2567';

export function resolveServerUrl(): string {
  return import.meta.env.VITE_SERVER_URL || DEFAULT_SERVER_URL;
}

function toHttpUrl(wsUrl: string, path: string): string {
  try {
    const u = new URL(wsUrl);
    u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
    u.pathname = path;
    u.search = '';
    return u.toString();
  } catch {
    return wsUrl.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:').replace(/\/$/, '') + path;
  }
}

async function wakeServer(serverUrl: string): Promise<void> {
  const healthUrl = toHttpUrl(serverUrl, '/health');
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const res = await fetch(healthUrl, { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) return;
    } catch {
      clearTimeout(timer);
    }
  }
}

export class RaidConnection {
  private leftOnPurpose = false;
  private reconnecting = false;
  private messageHandlers = new Map<string, Array<(payload: any) => void>>();
  private lostHandler: ((code: number) => void) | null = null;

  private constructor(
    private readonly client: Client,
    private room: Room,
    readonly serverUrl: string,
  ) {
    this.bindRoomEvents(room);
  }

  static async join(options: RaidJoinOptions, serverUrl = resolveServerUrl()): Promise<RaidConnection> {
    const client = new Client(serverUrl);
    await wakeServer(serverUrl);
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const room = await client.joinOrCreate('raid', options);
        return new RaidConnection(client, room, serverUrl);
      } catch (err) {
        lastErr = err;
        if (attempt === 0) {
          await wakeServer(serverUrl);
        }
      }
    }
    const detail = lastErr instanceof Error && lastErr.message ? ` (${lastErr.message})` : '';
    throw new Error(`Não foi possível conectar ao servidor do jogo em ${serverUrl}${detail}.`);
  }

  private bindRoomEvents(room: Room): void {
    for (const [type, handlers] of this.messageHandlers.entries()) {
      for (const h of handlers) {
        room.onMessage(type, h);
      }
    }
    room.onLeave((code) => {
      if (this.leftOnPurpose) return;
      if (code !== 1000 && room.reconnectionToken && !this.reconnecting) {
        void this.tryReconnect(room.reconnectionToken, code);
        return;
      }
      this.lostHandler?.(code);
    });
    room.onError((code) => {
      if (this.leftOnPurpose || this.reconnecting) return;
      this.lostHandler?.(code);
    });
  }

  private async tryReconnect(token: string, code: number): Promise<void> {
    this.reconnecting = true;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const newRoom = await this.client.reconnect(token);
        if (this.leftOnPurpose) {
          await newRoom.leave();
          this.reconnecting = false;
          return;
        }
        this.room = newRoom;
        this.reconnecting = false;
        this.bindRoomEvents(newRoom);
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 800));
      }
    }
    this.reconnecting = false;
    if (!this.leftOnPurpose) {
      this.lostHandler?.(code);
    }
  }

  get sessionId(): string {
    return this.room.sessionId;
  }

  get state(): any {
    return this.room.state;
  }

  send<K extends keyof ClientMessages>(type: K, payload: ClientMessages[K]): void {
    if (this.reconnecting) return;
    try {
      this.room.send(type, payload);
    } catch {
    }
  }

  onMessage<K extends keyof ServerMessages>(type: K, handler: (payload: ServerMessages[K]) => void): void {
    const key = String(type);
    const list = this.messageHandlers.get(key) ?? [];
    list.push(handler);
    this.messageHandlers.set(key, list);
    this.room.onMessage(key, handler);
  }

  onFirstState(handler: (state: any) => void): void {
    this.room.onStateChange.once(handler);
  }

  onConnectionLost(handler: (code: number) => void): void {
    this.lostHandler = handler;
  }

  async leave(): Promise<void> {
    this.leftOnPurpose = true;
    try {
      await this.room.leave();
    } catch {
    }
  }
}

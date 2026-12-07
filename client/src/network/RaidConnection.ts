import { Client, type Room } from 'colyseus.js';
import type { ClientMessages, RaidJoinOptions, ServerMessages } from '@spritebreach/shared';

export const DEFAULT_SERVER_URL = 'ws://localhost:2567';

export function resolveServerUrl(): string {
  return import.meta.env.VITE_SERVER_URL || DEFAULT_SERVER_URL;
}

export class RaidConnection {
  private leftOnPurpose = false;

  private constructor(
    private readonly room: Room,
    readonly serverUrl: string,
  ) {}

  static async join(options: RaidJoinOptions, serverUrl = resolveServerUrl()): Promise<RaidConnection> {
    const client = new Client(serverUrl);
    try {
      const room = await client.joinOrCreate('raid', options);
      return new RaidConnection(room, serverUrl);
    } catch (err) {
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      throw new Error(`Não foi possível conectar ao servidor do jogo em ${serverUrl}${detail}.`);
    }
  }

  get sessionId(): string {
    return this.room.sessionId;
  }

  get state(): any {
    return this.room.state;
  }

  send<K extends keyof ClientMessages>(type: K, payload: ClientMessages[K]): void {
    this.room.send(type, payload);
  }

  onMessage<K extends keyof ServerMessages>(type: K, handler: (payload: ServerMessages[K]) => void): void {
    this.room.onMessage(type, handler);
  }

  onFirstState(handler: (state: any) => void): void {
    this.room.onStateChange.once(handler);
  }

  onConnectionLost(handler: (code: number) => void): void {
    this.room.onLeave((code) => {
      if (!this.leftOnPurpose) handler(code);
    });
    this.room.onError((code) => {
      if (!this.leftOnPurpose) handler(code);
    });
  }

  async leave(): Promise<void> {
    this.leftOnPurpose = true;
    await this.room.leave();
  }
}

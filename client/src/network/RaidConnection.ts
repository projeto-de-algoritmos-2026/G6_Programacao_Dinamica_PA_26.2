import { Client, type Room } from 'colyseus.js';
import type { ClientMessages, RaidJoinOptions, ServerMessages } from '@spritebreach/shared';

export const DEFAULT_SERVER_URL = 'ws://localhost:2567';

export function resolveServerUrl(): string {
  return import.meta.env.VITE_SERVER_URL || DEFAULT_SERVER_URL;
}

/**
 * Camada de rede do cliente: encapsula o Colyseus e expõe envio e recebimento
 * de mensagens tipados pelo contrato em @spritebreach/shared (ClientMessages e
 * ServerMessages). Assim um erro de digitação no nome da mensagem ou um campo
 * faltando vira erro de compilação, e não um bug silencioso em produção.
 */
export class RaidConnection {
  private leftOnPurpose = false;

  private constructor(
    private readonly room: Room,
    readonly serverUrl: string,
  ) {}

  /** Entra (ou cria) uma sala de raid. Lança um erro com mensagem amigável se o servidor estiver fora do ar. */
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

  /** Estado sincronizado da sala (schema do servidor). */
  get state(): any {
    return this.room.state;
  }

  send<K extends keyof ClientMessages>(type: K, payload: ClientMessages[K]): void {
    this.room.send(type, payload);
  }

  onMessage<K extends keyof ServerMessages>(type: K, handler: (payload: ServerMessages[K]) => void): void {
    this.room.onMessage(type, handler);
  }

  /** Chamado uma única vez, quando chega o primeiro estado completo da sala. */
  onFirstState(handler: (state: any) => void): void {
    this.room.onStateChange.once(handler);
  }

  /**
   * Chamado se a conexão terminar sem que o jogador tenha saído (servidor
   * desligou ou reiniciou, rede caiu etc.). Não dispara em leave(). Atenção:
   * um desligamento gracioso do servidor fecha com o código 4000, o mesmo de
   * uma saída normal, então quem decide se isso é uma queda é o chamador
   * (por exemplo, ignorando quando a raid já terminou).
   */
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

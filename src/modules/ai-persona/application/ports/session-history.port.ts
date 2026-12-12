import type { ChatTurn } from "../../domain/services/persona-prompt-assembler.service.ts";

export interface ISessionHistoryPort {
  push(sessionKey: string, turn: ChatTurn): Promise<void>;
  list(sessionKey: string): Promise<ChatTurn[]>;
}

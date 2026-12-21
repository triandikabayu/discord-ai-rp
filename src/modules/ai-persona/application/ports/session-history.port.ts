import type { ChatTurn } from "../../domain/services/persona-prompt-assembler.service.ts";

export interface ISessionHistoryPort {
  scene(sessionKey: string): Promise<string>;
  setScene(sessionKey: string, description: string): Promise<void>;
  replaceLast(sessionKey: string, turn: ChatTurn): Promise<void>;
  push(sessionKey: string, turn: ChatTurn): Promise<void>;
  list(sessionKey: string): Promise<ChatTurn[]>;
}

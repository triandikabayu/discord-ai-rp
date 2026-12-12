import type { ISessionHistoryPort } from "../ports/session-history.port.ts";
import type { ChatTurn } from "../../domain/services/persona-prompt-assembler.service.ts";

export type ProxiedOrHumanTurn = ChatTurn;

export class AppendSessionHistoryHandler {
  constructor(private readonly history: ISessionHistoryPort) {}

  async execute(sessionKey: string, turn: ProxiedOrHumanTurn): Promise<void> {
    await this.history.push(sessionKey, turn);
  }
}

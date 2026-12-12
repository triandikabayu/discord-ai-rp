import type { ChatTurn } from "./persona-prompt-assembler.service.ts";

export const MAX_CONSECUTIVE_AI_TURNS = 2;

export class AntiLoopGuardService {
  canRespond(history: readonly ChatTurn[], senderIsAi: boolean): boolean {
    void senderIsAi;
    let consecutiveAi = 0;
    for (let i = history.length - 1; i >= 0; i--) {
      const turn = history[i];
      if (!turn || !turn.isAi) break;
      consecutiveAi++;
    }
    return consecutiveAi < MAX_CONSECUTIVE_AI_TURNS;
  }
}

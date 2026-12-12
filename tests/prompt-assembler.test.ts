import { describe, expect, it } from "vitest";
import { PersonaPromptAssemblerService, TOKEN_BUDGET, estTokens, type ChatTurn } from "../src/modules/ai-persona/domain/services/persona-prompt-assembler.service.ts";
import { AntiLoopGuardService } from "../src/modules/ai-persona/domain/services/anti-loop-guard.service.ts";

const assembler = new PersonaPromptAssemblerService();
const guard = new AntiLoopGuardService();

const profile = {
  coreIdentity: "Pendekar muda yang suka diam.",
  worldviewAndRelationships: "Dunia penuh musuh; percaya sedikit orang.",
  speechStyle: "Singkat, dingin, sering memotong kalimat.",
  actionMannerisms: "*menarik pedang perlahan sambil menguap*",
  fewShotExamples: Array.from({ length: 5 }, (_, i) => ({ context: `konteks ${i}`, dialogue: `kalimat ${i}` })),
  inCharacterBoundaries: "Tidak pernah bertindak sebagai asisten AI.",
};

const loreChunks = Array.from({ length: 30 }, (_, i) => ({
  chunkText: `lore chunk ${i} ${"x".repeat(400)}`,
  sourceUrl: null,
  score: 1 - i / 100,
}));

const history: ChatTurn[] = Array.from({ length: 40 }, (_, i) => ({
  speakerName: i % 2 ? "Kael" : "Aya",
  isAi: i % 2 === 0,
  content: "pesan ".repeat(140),
  timestamp: i,
}));

describe("PersonaPromptAssemblerService", () => {
  it("caps few-shot anchors at token budget", () => {
    const result = assembler.assemble({ characterName: "Kael", profile, loreChunks: [], history: [], userMessage: "hai" });
    const anchorBlock = result.systemPrompt.split("## Dialogue Anchors")[1]?.split("##")[0] ?? "";
    expect(estTokens(anchorBlock)).toBeLessThanOrEqual(TOKEN_BUDGET.fewShot);
  });

  it("caps lore chunks at token budget, keeping highest scores", () => {
    const result = assembler.assemble({ characterName: "Kael", profile, loreChunks, history: [], userMessage: "hai" });
    const loreBlock = result.systemPrompt.split("## Relevant Lore")[1]?.split("##")[0] ?? "";
    expect(estTokens(loreBlock)).toBeLessThanOrEqual(TOKEN_BUDGET.lore);
    expect(loreBlock).toContain("lore chunk 0");
    expect(loreBlock).not.toContain("lore chunk 29");
  });

  it("caps chat history at token budget, keeping the latest turns", () => {
    const result = assembler.assemble({ characterName: "Kael", profile, loreChunks: [], history, userMessage: "hai" });
    expect(result.historyTurns.length).toBeLessThan(history.length);
    expect(result.historyTurns.at(-1)?.timestamp).toBe(history.at(-1)?.timestamp);
    const total = result.historyTurns.reduce((sum, t) => sum + estTokens(`${t.speakerName}: ${t.content}`), 0);
    expect(total).toBeLessThanOrEqual(TOKEN_BUDGET.history);
  });

  it("keeps the profile section under the system token budget", () => {
    const result = assembler.assemble({ characterName: "Kael", profile, loreChunks, history: [], userMessage: "hai" });
    const profileSection = result.systemPrompt.split("## Dialogue Anchors")[0] ?? "";
    expect(estTokens(profileSection)).toBeLessThanOrEqual(TOKEN_BUDGET.system + 40);
  });

  it("keeps lore and anchors present even when long", () => {
    const result = assembler.assemble({ characterName: "Kael", profile, loreChunks, history: [], userMessage: "hai" });
    expect(result.systemPrompt).toContain("## Relevant Lore");
    expect(result.systemPrompt).toContain("## Dialogue Anchors");
  });
});

describe("AntiLoopGuardService", () => {
  const turn = (speakerName: string, isAi: boolean): ChatTurn => ({ speakerName, isAi, content: "x", timestamp: Date.now() });

  it("allows when last messages are human", () => {
    expect(guard.canRespond([turn("Aya", false)], false)).toBe(true);
  });

  it("blocks after max consecutive AI turns", () => {
    expect(guard.canRespond([turn("Aya", false), turn("Kael", true), turn("Rin", true)], false)).toBe(false);
  });

  it("allows one AI turn after human", () => {
    expect(guard.canRespond([turn("Aya", false), turn("Kael", true)], true)).toBe(true);
  });

  it("blocks AI-to-AI follow-up that would exceed the cap", () => {
    expect(guard.canRespond([turn("Aya", false), turn("Kael", true)], true)).toBe(true);
    expect(guard.canRespond([turn("Aya", false), turn("Kael", true), turn("Rin", true)], true)).toBe(false);
  });

  it("allows empty history", () => {
    expect(guard.canRespond([], false)).toBe(true);
  });
});

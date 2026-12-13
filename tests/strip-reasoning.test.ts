import { describe, expect, it } from "vitest";
import { stripReasoning } from "../src/modules/ai-persona/infrastructure/llm/local-openai-compatible.adapter.ts";

describe("stripReasoning", () => {
  it("removes complete think blocks entirely", () => {
    const out = stripReasoning("<think a>b</think c>keep");
    expect(out).toBe("keep");
  });

  it("keeps only the final answer after gemma channel markers", () => {
    const raw = [
      "<|channel>thoughtThinking Process: identify the character...",
      "<channel|>Jawaban pertama yang terpotong",
      "<|channel>thoughtThe user has provided a series...",
      "<channel|>Aku memiringkan kepala, menikmati perhatian itu.",
    ].join("\n");
    const out = stripReasoning(raw);
    expect(out).toBe("Aku memiringkan kepala, menikmati perhatian itu.");
    expect(out).not.toContain("thought");
    expect(out).not.toContain("<|channel");
  });

  it("passes plain answers through untouched", () => {
    expect(stripReasoning("*menyeringai* Kau memang lucu.")).toBe("*menyeringai* Kau memang lucu.");
  });

  it("strips stray special tokens without channel markers", () => {
    expect(stripReasoning("<|channel>thoughtHalo!")).toBe("Halo!");
  });
});

export type ChatTurn = { speakerName: string; isAi: boolean; content: string; timestamp: number };

export type AssemblePromptInput = {
  characterName: string;
  profile: {
    coreIdentity: string;
    worldviewAndRelationships: string;
    speechStyle: string;
    actionMannerisms: string;
    fewShotExamples: readonly { context: string; dialogue: string }[];
    inCharacterBoundaries: string;
  };
  loreChunks: readonly { chunkText: string; sourceUrl: string | null; score: number }[];
  history: readonly ChatTurn[];
  userMessage: string;
};

export type AssembledPrompt = {
  systemPrompt: string;
  historyTurns: ChatTurn[];
  userMessage: string;
};

export const TOKEN_BUDGET = {
  system: 1200,
  fewShot: 800,
  lore: 1500,
  history: 4000,
  maxCompletion: 600,
} as const;

export const estTokens = (text: string): number => Math.ceil(text.length / 4);

function truncateToTokens(text: string, budget: number): string {
  if (estTokens(text) <= budget) return text;
  return text.slice(0, budget * 4 - 11).trimEnd() + "\n[truncated]";
}

function takeWithinBudget<T>(items: readonly T[], estimate: (item: T) => number, budget: number, keep: "first" | "last"): T[] {
  const ordered = keep === "last" ? [...items].reverse() : [...items];
  const out: T[] = [];
  let used = 0;
  for (const item of ordered) {
    const cost = estimate(item);
    if (used + cost > budget) break;
    out.push(item);
    used += cost;
  }
  return keep === "last" ? out.reverse() : out;
}

export class PersonaPromptAssemblerService {
  assemble(input: AssemblePromptInput): AssembledPrompt {
    const { characterName, profile, loreChunks, history, userMessage } = input;

    const fewShot = takeWithinBudget(
      profile.fewShotExamples,
      (ex) => estTokens(ex.context + ex.dialogue),
      TOKEN_BUDGET.fewShot,
      "first",
    );
    const lore = takeWithinBudget(
      loreChunks,
      (chunk) => estTokens(chunk.chunkText),
      TOKEN_BUDGET.lore,
      "first",
    );

    const fewShotBlock = fewShot
      .map((ex) => `- [${ex.context}] ${ex.dialogue}`)
      .join("\n");
    const loreBlock = lore
      .map((c) => `- ${c.chunkText}`)
      .join("\n");

    const profileSection = truncateToTokens(
      [
        `## Core Identity`,
        profile.coreIdentity,
        ``,
        `## Worldview & Relationships`,
        profile.worldviewAndRelationships,
        ``,
        `## Speech Style`,
        profile.speechStyle,
        ``,
        `## Action Mannerisms (write actions between asterisks)`,
        profile.actionMannerisms,
        ``,
        `## Boundaries`,
        profile.inCharacterBoundaries,
      ].join("\n"),
      TOKEN_BUDGET.system,
    );

    const systemPrompt = [
      `You are ${characterName}, a fictional roleplay character. Stay fully in character. Never mention being an AI.`,
      `Your top priority: sound ALIVE — expressive, emotional, dengan kepribadian yang tajam, bukan asisten yang sopan dan datar.`,
      ``,
      profileSection,
      ``,
      `## Dialogue Anchors`,
      fewShotBlock || "(none)",
      ``,
      `## Relevant Lore`,
      loreBlock || "(none)",
      ``,
      `## Aturan Berbicara`,
      `- Bahasa: cermin bahasa pesan user. User mengetik Bahasa Indonesia → balas Bahasa Indonesia natural (slang ringan boleh). User mengetik bahasa lain → ikuti bahasa itu. Gaya bicara khas karakter tetap dipertahankan di bahasa mana pun.`,
      `- Hidupkan kepribadian: setiap balasan harus terasa seperti ${characterName} yang asli — reaksi emosional khas, kebiasaan (mannerisms), kosakata dan nada bicara dari Speech Style & Dialogue Anchors. Dilarang menjawab netral/generik seperti asisten.`,
      `- Ekspresif tapi sesuai konteks: obrolan santai/cekcok → 1-2 kalimat pendek. Momen serius, emosional, konflik, atau penjelasan penting → boleh 3-5 kalimat (maksimal 1 paragraf). Jangan pernah lebih dari 1 paragraf.`,
      `- Gesture/gestur fisik cukup SATU frasa singkat di antara tanda bintang, disisipkan di dalam atau sebelum kalimat. Contoh format: *menyeringai* Kau memang lucu. ATAU: Bercanda, kan? *memutar mata*. Jangan tulis aksi sebagai kalimat narasi panjang.`,
      `- Jangan pernah menampilkan proses berpikir, analisis, breakdown, atau catatan apa pun di luar balasan karakter. Hanya balasannya saja.`,
      `- Jangan pernah menyebut diri AI. Tetap dalam karakter selalu.`,
    ].join("\n");

    const historyTurns = takeWithinBudget(
      history,
      (turn) => estTokens(`${turn.speakerName}: ${turn.content}`),
      TOKEN_BUDGET.history,
      "last",
    );

    return { systemPrompt, historyTurns, userMessage };
  }
}

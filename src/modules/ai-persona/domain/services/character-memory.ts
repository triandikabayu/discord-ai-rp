export type Relationship = {
  mood: "netral" | "waspada" | "senang" | "kecewa" | "lega";
  trust: number;
  familiarity: number;
  lastInteraction: number;
};

export function respondToPlayer(previous: Relationship | null, text: string, now: number): Relationship {
  let mood: Relationship["mood"] = previous && now - previous.lastInteraction < 3600000 ? previous.mood : "netral";
  let delta = 0;
  if (/\b(khianati|berbohong padamu|membencimu|benci kamu)\b/i.test(text)) {
    mood = "kecewa";
    delta = -2;
  } else if (/\b(bahaya|awas|hati-hati|ambush)\b/i.test(text)) {
    mood = "waspada";
  } else if (/\b(maafkan aku|aku minta maaf|i'm sorry)\b/i.test(text)) {
    mood = "lega";
    delta = 1;
  } else if (/\b(terima kasih|makasih|thank you)\b/i.test(text)) {
    mood = "senang";
    delta = 1;
  }
  return {
    mood, trust: Math.min(10, Math.max(-10, (previous?.trust ?? 0) + delta)),
    familiarity: Math.min(100, (previous?.familiarity ?? 0) + 1), lastInteraction: now,
  };
}

export function memoryTopic(text: string): string | null {
  if (text.trim().endsWith("?") || /\b(siapa|ingat|remember|what)\b.*\b(namaku|nama saya|my name)\b/i.test(text)) return null;
  if (/\b(namaku|nama saya|panggil aku|my name is|call me)\b/i.test(text)) return "name";
  if (/\b(aku sebenarnya|aku adalah|i am actually)\b/i.test(text)) return "identity";
  if (/\b(janji|berjanji|besok|ingatlah|rahasia|pernah|kemarin|bertemu di|promise|remember|tomorrow|yesterday|secret)\b/i.test(text)) {
    return text.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 500);
  }
  return null;
}

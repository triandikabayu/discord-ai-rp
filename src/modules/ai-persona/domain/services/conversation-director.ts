import type { AiCharacterPersona } from "../entities/ai-character-persona.ts";
import type { ChatTurn } from "./persona-prompt-assembler.service.ts";

export function mentions(text: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, "iu").test(text);
}

export function chooseSpeaker(
  candidates: readonly AiCharacterPersona[], text: string, senderId: string | undefined,
  referencedId: string | undefined, history: readonly ChatTurn[], directedElsewhere: boolean,
): AiCharacterPersona | undefined {
  const others = candidates.filter(c => c.id !== senderId);
  const direct = others.find(c => c.id === referencedId);
  if (direct) return direct;
  const named = others.filter(c => mentions(text, c.name)).sort((a, b) => b.name.length - a.name.length);
  if (named.length) return named[0];
  if (senderId || directedElsewhere || !text.trim()) return;
  const recent = history.filter(t => t.isAi).map(t => t.speakerId);
  return others.filter(c => c.mode === "ACTIVE")
    .sort((a, b) => recent.lastIndexOf(a.id) - recent.lastIndexOf(b.id) || a.id.localeCompare(b.id))[0];
}

export function cleanReply(raw: string, name: string, previous?: string): string {
  let text = raw.trim();
  if (text.startsWith("{")) {
    try {
      const data: unknown = JSON.parse(text);
      if (!data || typeof data !== "object" || !("reply" in data) || typeof data.reply !== "string") return "";
      text = data.reply.trim();
    } catch {
      return "";
    }
  }
  const prefix = name.toLowerCase() + ":";
  while (text.toLowerCase().startsWith(prefix)) text = text.slice(prefix.length).trim();
  const gesture = text.match(/^\*[^*]+\*\s*/)?.[0];
  if (gesture && previous?.startsWith(gesture.trim()) && text.length > gesture.length) text = text.slice(gesture.length);
  return text.slice(0, 1900).trim();
}

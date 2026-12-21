import type { Relationship } from "../services/character-memory.ts";

export type MemoryScope = { guildId: string; sessionKey: string; characterId: string; playerId: string };
export type Memory = { id: string; content: string };
export type MemoryEntry = { topic: string; content: string; embedding: number[] };

export interface MemoryRepository {
  recall(scope: MemoryScope, vector: number[]): Promise<{ relationship: Relationship | null; memories: Memory[] }>;
  remember(scope: MemoryScope, relationship: Relationship, entry: MemoryEntry | null): Promise<void>;
  forget(scope: MemoryScope, id: string): Promise<boolean>;
}

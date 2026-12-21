import type { ChatTurn } from "../domain/services/persona-prompt-assembler.service.ts";

export type SummonCharacterInput = {
  guildId: string;
  sessionKey: string;
  channelId: string;
  threadId?: string | undefined;
  name: string;
  wikiUrl?: string | undefined;
  avatarUrl?: string | undefined;
};

export type SummonCharacterOutput = {
  aiCharacterId: string;
  name: string;
  avatarUrl: string | null;
  loreChunkCount: number;
  greeting: string;
  learnedFrom: "wiki" | "llm-baseline";
};

export type GenerateReplyInput = {
  guildId: string;
  channelId: string;
  threadId?: string | undefined;
  sessionKey: string;
  messageId: string;
  authorId: string;
  authorName: string;
  authorIsAi: boolean;
  characterId?: string | undefined;
  onStart?: () => void;
  content: string;
  referencedMessageId?: string | undefined;
};

export type GenerateReplyOutput = {
  responded: boolean;
  reason?: "no-active-character" | "not-triggered" | "anti-loop" | "llm-error";
  reply?: { aiCharacterId: string; characterName: string; model: string; content: string };
};

export type SessionCharacterView = {
  aiCharacterId: string;
  name: string;
  mode: "PASSIVE" | "ACTIVE";
  loreChunkCount: number;
};

export type ChatTurnDTO = ChatTurn;

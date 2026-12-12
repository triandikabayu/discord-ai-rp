export type WebhookSendPayload = {
  username: string;
  avatarUrl: string | null;
  content: string;
};

export interface IWebhookDispatcherPort {
  send(channelId: string, payload: WebhookSendPayload): Promise<string>;
  edit(channelId: string, webhookMessageId: string, content: string): Promise<void>;
  delete(channelId: string, webhookMessageId: string): Promise<void>;
}

export type AttributionRecord = {
  webhookMessageId: string;
  guildId: string;
  channelId: string;
  sessionKey: string;
  authorId: string | null;
  characterId: string;
  characterName: string;
  isAi: boolean;
  model?: string;
};

export interface IAttributionPort {
  set(record: AttributionRecord): Promise<void>;
  get(webhookMessageId: string): Promise<AttributionRecord | null>;
  delete(webhookMessageId: string): Promise<void>;
}

export type AutoProxyMode = "OFF" | "LATCH" | "STICKY";

export type AutoProxyState = { mode: AutoProxyMode; activeCharacterId: string | null };

export interface IAutoProxyStatePort {
  get(sessionKey: string, userId: string): Promise<AutoProxyState | null>;
  set(sessionKey: string, userId: string, state: AutoProxyState): Promise<void>;
}

export interface IMessageRemovalPort {
  delete(channelId: string, messageId: string): Promise<void>;
}

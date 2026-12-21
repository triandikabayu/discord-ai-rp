export type ProxiedMessageSentEvent = {
  guildId: string;
  channelId: string;
  threadId?: string | undefined;
  sessionKey: string;
  messageId: string;
  authorId: string;
  referencedMessageId?: string | undefined;
  characterId: string;
  characterName: string;
  content: string;
};

export type HumanMessageSentEvent = {
  guildId: string;
  channelId: string;
  threadId?: string | undefined;
  sessionKey: string;
  messageId: string;
  authorId: string;
  authorName: string;
  content: string;
  referencedMessageId?: string | undefined;
};

export type AiCharacterRepliedEvent = {
  guildId: string;
  channelId: string;
  threadId?: string | undefined;
  sessionKey: string;
  messageId: string;
  aiCharacterId: string;
  characterName: string;
  model: string;
  content: string;
};

export type DomainEventMap = {
  ProxiedMessageSentEvent: ProxiedMessageSentEvent;
  HumanMessageSentEvent: HumanMessageSentEvent;
  AiCharacterRepliedEvent: AiCharacterRepliedEvent;
};

export type DomainEventName = keyof DomainEventMap;

type Handler<K extends DomainEventName> = (payload: DomainEventMap[K]) => void | Promise<void>;

export class EventBus {
  private readonly handlers = new Map<DomainEventName, Set<Handler<never>>>();

  on<K extends DomainEventName>(name: K, handler: Handler<K>): void {
    const set = this.handlers.get(name) ?? new Set();
    set.add(handler as Handler<never>);
    this.handlers.set(name, set);
  }

  async publish<K extends DomainEventName>(name: K, payload: DomainEventMap[K]): Promise<void> {
    for (const handler of this.handlers.get(name) ?? []) {
      await (handler as Handler<K>)(payload);
    }
  }
}

import { ok, type Result } from "../../../../shared-kernel/result.ts";
import type { EventBus } from "../../../../shared-kernel/event-bus.ts";
import type {
  IAutoProxyStatePort,
  IAttributionPort,
  IMessageRemovalPort,
  IWebhookDispatcherPort,
} from "../../../../shared-kernel/ports.ts";
import { isOoc, ProxyTagMatcherService, type TagCandidate } from "../../domain/services/proxy-tag-matcher.service.ts";
import { ProxyTag } from "../../../character-persona/domain/value-objects/proxy-tag.ts";
import type { ICharacterPersonaPublicApi } from "../../../character-persona/public-api.ts";

export type SendProxiedMessageInput = {
  guildId: string;
  channelId: string;
  threadId?: string | undefined;
  sessionKey: string;
  messageId: string;
  referencedMessageId?: string | undefined;
  authorId: string;
  content: string;
};

export type SendProxiedMessageOutput = "proxied" | "passthrough";

export class SendProxiedMessageHandler {
  private readonly matcher = new ProxyTagMatcherService();

  constructor(
    private readonly personas: ICharacterPersonaPublicApi,
    private readonly autoproxy: IAutoProxyStatePort,
    private readonly webhooks: IWebhookDispatcherPort,
    private readonly attribution: IAttributionPort,
    private readonly removal: IMessageRemovalPort,
    private readonly events: EventBus,
  ) {}

  async execute(input: SendProxiedMessageInput): Promise<Result<SendProxiedMessageOutput, string>> {
    if (isOoc(input.content)) return ok("passthrough");

    const [candidates, state] = await Promise.all([
      this.personas.listTagCandidates(input.guildId, input.authorId),
      this.autoproxy.get(input.sessionKey, input.authorId),
    ]);

    const tagCandidates: TagCandidate[] = [];
    for (const c of candidates) {
      const tag = ProxyTag.create(c.tag);
      if (tag.ok) tagCandidates.push({ characterId: c.characterId, tag: tag.value });
    }

    const byId = new Map(candidates.map((c) => [c.characterId, c]));
    let target: { characterId: string; displayName: string; avatarUrl: string | null } | null = null;
    let content = input.content;

    const matched = this.matcher.match(input.content, tagCandidates);
    const mode = state?.mode ?? "OFF";
    const activeId = state?.activeCharacterId ?? null;

    if (mode === "STICKY" && activeId) {
      target = byId.get(activeId) ?? (await this.personas.getSummary(input.guildId, activeId));
      const ownTag = matched?.characterId === activeId ? matched : null;
      if (ownTag) content = ownTag.tag.stripTags(input.content);
    } else if (matched) {
      target = byId.get(matched.characterId) ?? null;
      content = matched.tag.stripTags(input.content);
      if (mode === "LATCH") {
        await this.autoproxy.set(input.sessionKey, input.authorId, {
          mode: "LATCH",
          activeCharacterId: matched.characterId,
        });
      }
    } else if (mode === "LATCH" && activeId) {
      target = byId.get(activeId) ?? (await this.personas.getSummary(input.guildId, activeId));
    }

    if (!target) return ok("passthrough");

    const webhookMessageId = await this.webhooks.send(input.threadId ?? input.channelId, {
      username: target.displayName,
      avatarUrl: target.avatarUrl,
      content,
    });
    await this.removal.delete(input.threadId ?? input.channelId, input.messageId);
    await this.attribution.set({
      webhookMessageId,
      guildId: input.guildId,
      channelId: input.channelId,
      sessionKey: input.sessionKey,
      authorId: input.authorId,
      characterId: target.characterId,
      characterName: target.displayName,
      isAi: false,
    });
    await this.events.publish("ProxiedMessageSentEvent", {
      guildId: input.guildId,
      channelId: input.channelId,
      threadId: input.threadId,
      sessionKey: input.sessionKey,
      messageId: webhookMessageId,
      referencedMessageId: input.referencedMessageId,
      authorId: input.authorId,
      characterId: target.characterId,
      characterName: target.displayName,
      content,
    });
    return ok("proxied");
  }
}

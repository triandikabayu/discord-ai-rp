import { ChannelType, Client } from "discord.js";
import type { EventBus } from "../../../../../shared-kernel/event-bus.ts";
import type { GenerateCharacterReplyHandler } from "../../../application/commands/generate-character-reply.handler.ts";

export class AiReplySubscriber {
  constructor(
    private readonly handler: GenerateCharacterReplyHandler,
    private readonly client: Client,
  ) {}

  register(bus: EventBus): void {
    void bus.on("ProxiedMessageSentEvent", (event) =>
      this.respond(event, event.characterName, false, undefined),
    );
    void bus.on("HumanMessageSentEvent", (event) =>
      this.respond(event, event.authorName, false, event.referencedMessageId),
    );
    void bus.on("AiCharacterRepliedEvent", (event) =>
      this.respond(
        { ...event, authorId: "" },
        event.characterName,
        true,
        undefined,
      ),
    );
  }

  private async respond(
    event: { guildId: string; channelId: string; threadId?: string | undefined; sessionKey: string; messageId: string; authorId: string; content: string },
    authorName: string,
    authorIsAi: boolean,
    referencedMessageId: string | undefined,
  ): Promise<void> {
    const channel = await this.client.channels.fetch(event.channelId).catch(() => null);
    const canType = channel && (channel.type === ChannelType.GuildText || channel.isThread());

    let typing = true;
    if (canType) {
      void channel.sendTyping();
      const typingLoop = setInterval(() => {
        if (typing) void channel.sendTyping();
      }, 7000);
      try {
        await this.handler.execute({
          guildId: event.guildId,
          channelId: event.channelId,
          threadId: event.threadId,
          sessionKey: event.sessionKey,
          messageId: event.messageId,
          authorId: event.authorId,
          authorName,
          authorIsAi,
          content: event.content,
          referencedMessageId,
        });
      } finally {
        typing = false;
        clearInterval(typingLoop);
      }
      return;
    }

    await this.handler.execute({
      guildId: event.guildId,
      channelId: event.channelId,
      threadId: event.threadId,
      sessionKey: event.sessionKey,
      messageId: event.messageId,
      authorId: event.authorId,
      authorName,
      authorIsAi,
      content: event.content,
      referencedMessageId,
    });
  }
}

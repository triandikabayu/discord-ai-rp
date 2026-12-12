import type { Client, Message } from "discord.js";
import type { AppContext } from "../context.ts";
import { isOoc } from "../../modules/proxy-messaging/domain/services/proxy-tag-matcher.service.ts";

export const sessionKeyOf = (message: Message): { sessionKey: string; channelId: string; threadId?: string | undefined } => {
  const guildId = message.guildId!;
  const isThread = message.channel.isThread();
  const channelId = isThread ? message.channel.parentId! : message.channelId;
  const threadId = isThread ? message.channelId : undefined;
  return {
    sessionKey: threadId ? `${guildId}:${channelId}:${threadId}` : `${guildId}:${channelId}`,
    channelId,
    threadId,
  };
};

export function registerMessageCreate(client: Client, ctx: AppContext): void {
  client.on("messageCreate", async (message) => {
    try {
      if (!message.guildId || message.author.bot) return;
      const settings = await ctx.guildConfig.get(message.guildId);
      if (settings.rpChannelWhitelist.length > 0 && !settings.rpChannelWhitelist.includes(message.channelId)) return;
      if (settings.rpChannelBlacklist.includes(message.channelId)) return;
      if (isOoc(message.content, settings.oocPrefixes)) return;

      const { sessionKey, channelId, threadId } = sessionKeyOf(message);
      const result = await ctx.sendProxied.execute({
        guildId: message.guildId,
        channelId,
        threadId,
        sessionKey,
        messageId: message.id,
        authorId: message.author.id,
        content: message.content,
      });
      if (!result.ok || result.value !== "passthrough") return;

      await ctx.events.publish("HumanMessageSentEvent", {
        guildId: message.guildId,
        channelId,
        threadId,
        sessionKey,
        messageId: message.id,
        authorId: message.author.id,
        authorName: message.author.username,
        content: message.content,
        referencedMessageId: message.reference?.messageId,
      });
    } catch (error) {
      console.error("[messageCreate]", error);
    }
  });
}

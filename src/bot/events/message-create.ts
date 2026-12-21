import { logError } from "../log-error.ts";
import type { Client, Message } from "discord.js";
import type { AppContext } from "../context.ts";
import { isOoc } from "../../modules/proxy-messaging/domain/services/proxy-tag-matcher.service.ts";

export const sessionKeyOf = (
  message: Message,
): { guildId: string; sessionKey: string; channelId: string; threadId?: string | undefined } => {
  const isThread = message.channel.isThread();
  const channelId = isThread ? message.channel.parentId! : message.channelId;
  const threadId = isThread ? message.channelId : undefined;
  const guildId = message.guildId ?? message.author.id;
  return {
    guildId,
    sessionKey: threadId ? `${guildId}:${channelId}:${threadId}` : `${guildId}:${channelId}`,
    channelId,
    threadId,
  };
};

export function registerMessageCreate(client: Client, ctx: AppContext): void {
  client.on("messageCreate", async (message) => {
    try {
      if (message.author.bot) return;
      const inGuild = message.inGuild();
      const settings = inGuild ? await ctx.guildConfig.get(message.guildId!) : null;
      if (settings) {
        const parent = message.channel.isThread() ? message.channel.parentId : null;
        if (settings.rpChannelWhitelist.length > 0 && !settings.rpChannelWhitelist.some(id => id === message.channelId || id === parent)) return;
        if (settings.rpChannelBlacklist.some(id => id === message.channelId || id === parent)) return;
      }
      if (isOoc(message.content, settings?.oocPrefixes)) return;

      const { guildId, sessionKey, channelId, threadId } = sessionKeyOf(message);
      const result = await ctx.sendProxied.execute({
        guildId,
        channelId,
        threadId,
        sessionKey,
        messageId: message.id,
        referencedMessageId: message.reference?.messageId,
        authorId: message.author.id,
        content: message.content,
      });
      if (!result.ok || result.value !== "passthrough") return;

      await ctx.events.publish("HumanMessageSentEvent", {
        guildId,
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
      logError("[messageCreate]", error);
    }
  });
}

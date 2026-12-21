import {
  ChannelType,
  Client,
  PermissionFlagsBits,
  WebhookClient,
  type TextChannel,
} from "discord.js";
import type { Redis } from "ioredis";
import type { IWebhookDispatcherPort, WebhookSendPayload } from "../../../shared-kernel/ports.ts";

type CachedWebhook = { id: string; token: string };

const cacheKey = (channelId: string): string => `webhook:channel:${channelId}`;

export class WebhookPoolAdapter implements IWebhookDispatcherPort {
  constructor(
    private readonly client: Client,
    private readonly redis: Redis,
  ) {}

  private async getChannel(channelId: string): Promise<TextChannel | null> {
    const channel = await this.client.channels.fetch(channelId).catch(() => null);
    if (!channel) return null;
    const textChannel = channel.isThread() ? channel.parent : channel;
    if (!textChannel || textChannel.type !== ChannelType.GuildText) return null;
    return textChannel as TextChannel;
  }

  private async getWebhook(channelId: string): Promise<CachedWebhook> {
    const cached = await this.redis.get(cacheKey(channelId));
    if (cached) return JSON.parse(cached) as CachedWebhook;

    const textChannel = await this.getChannel(channelId);
    if (!textChannel) throw new Error(`Channel ${channelId} is not a guild text channel`);
    const me = textChannel.guild.members.me;
    if (!me?.permissionsIn(textChannel).has(PermissionFlagsBits.ManageWebhooks)) {
      throw new Error("Bot butuh izin ManageWebhooks di channel ini.");
    }

    const existing = await textChannel.fetchWebhooks();
    const mine = existing.find((wh) => wh.owner?.id === this.client.user?.id && wh.token);
    if (mine?.token) {
      const webhook = { id: mine.id, token: mine.token };
      await this.redis.set(cacheKey(channelId), JSON.stringify(webhook));
      return webhook;
    }

    const created = await textChannel.createWebhook({
      name: "RP Proxy",
      reason: "Roleplay proxy messaging",
    });
    if (!created.token) throw new Error("Created webhook has no token");
    const webhook = { id: created.id, token: created.token };
    await this.redis.set(cacheKey(channelId), JSON.stringify(webhook));
    return webhook;
  }

  private async invalidate(channelId: string): Promise<void> {
    await this.redis.del(cacheKey(channelId));
  }

  private async withWebhook<T>(channelId: string, action: (client: WebhookClient) => Promise<T>): Promise<T> {
    const webhook = await this.getWebhook(channelId);
    const client = new WebhookClient({ id: webhook.id, token: webhook.token });
    try {
      return await action(client);
    } catch (error) {
      if (!(error instanceof Error && "code" in error && (error.code === 10015 || error.code === 50027))) throw error;
      await this.invalidate(channelId);
      const fresh = await this.getWebhook(channelId);
      return action(new WebhookClient({ id: fresh.id, token: fresh.token }));
    }
  }

  private async destination(channelId: string) {
    const channel = await this.client.channels.fetch(channelId);
    if (!channel) throw new Error("Discord channel unavailable");
    if (channel.isThread()) {
      if (!channel.parentId) throw new Error("Missing thread parent");
      return { dm: false, parent: channel.parentId, threadId: channel.id };
    }
    return { dm: channel.isDMBased(), parent: channelId, threadId: undefined };
  }

  private async dmSend(channelId: string, payload: WebhookSendPayload): Promise<string> {
    const channel = await this.client.channels.fetch(channelId);
    if (!channel || !("send" in channel) || typeof channel.send !== "function") {
      throw new Error(`Cannot resolve DM channel ${channelId}`);
    }
    const prefix = payload.username ? `**${payload.username}**\n` : "";
    const message = await channel.send(`${prefix}${payload.content}`);
    return message.id;
  }

  async send(channelId: string, payload: WebhookSendPayload): Promise<string> {
    const { dm, parent, threadId } = await this.destination(channelId);
    if (dm) return this.dmSend(channelId, payload);
    const message = await this.withWebhook(parent, (client) =>
      client.send({
        ...(threadId ? { threadId } : {}),
        allowedMentions: { parse: [] },
        username: payload.username.slice(0, 80),
        content: payload.content,
        ...(payload.avatarUrl ? { avatarURL: payload.avatarUrl } : {}),
      }),
    );
    return message.id;
  }

  async edit(channelId: string, webhookMessageId: string, content: string): Promise<void> {
    const { dm, parent, threadId } = await this.destination(channelId);
    if (dm) {
      const channel = await this.client.channels.fetch(channelId);
      await (channel as { messages: { edit: (id: string, o: { content: string }) => Promise<unknown> } }).messages.edit(webhookMessageId, { content });
      return;
    }
    await this.withWebhook(parent, (client) => client.editMessage(webhookMessageId, { content, allowedMentions: { parse: [] }, ...(threadId ? { threadId } : {}) }));
  }

  async delete(channelId: string, webhookMessageId: string): Promise<void> {
    const { dm, parent, threadId } = await this.destination(channelId);
    if (dm) {
      const channel = await this.client.channels.fetch(channelId);
      await (channel as { messages: { delete: (id: string) => Promise<unknown> } }).messages.delete(webhookMessageId).catch(() => undefined);
      return;
    }
    await this.withWebhook(parent, (client) => client.deleteMessage(webhookMessageId, threadId));
  }
}

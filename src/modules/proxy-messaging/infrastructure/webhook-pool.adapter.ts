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
    } catch {
      await this.invalidate(channelId);
      const fresh = await this.getWebhook(channelId);
      return action(new WebhookClient({ id: fresh.id, token: fresh.token }));
    }
  }

  // ponytail: DM tidak bisa webhook → kirim sebagai pesan bot biasa (nama karakter hilang, konten tetap)
  private async isDm(channelId: string): Promise<boolean> {
    const channel = await this.client.channels.fetch(channelId).catch(() => null);
    return Boolean(channel && !channel.isThread() && (channel.type === ChannelType.DM || channel.type === ChannelType.GroupDM));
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
    if (await this.isDm(channelId)) return this.dmSend(channelId, payload);
    const message = await this.withWebhook(channelId, (client) =>
      client.send({
        username: payload.username.slice(0, 80),
        content: payload.content,
        ...(payload.avatarUrl ? { avatarURL: payload.avatarUrl } : {}),
      }),
    );
    return message.id;
  }

  async edit(channelId: string, webhookMessageId: string, content: string): Promise<void> {
    if (await this.isDm(channelId)) {
      const channel = await this.client.channels.fetch(channelId);
      await (channel as { messages: { edit: (id: string, o: { content: string }) => Promise<unknown> } }).messages.edit(webhookMessageId, { content });
      return;
    }
    await this.withWebhook(channelId, (client) => client.editMessage(webhookMessageId, { content }));
  }

  async delete(channelId: string, webhookMessageId: string): Promise<void> {
    if (await this.isDm(channelId)) {
      const channel = await this.client.channels.fetch(channelId);
      await (channel as { messages: { delete: (id: string) => Promise<unknown> } }).messages.delete(webhookMessageId).catch(() => undefined);
      return;
    }
    await this.withWebhook(channelId, (client) => client.deleteMessage(webhookMessageId));
  }
}

import { ChannelType, Client, type TextChannel } from "discord.js";
import type { IMessageRemovalPort } from "../../../shared-kernel/ports.ts";

export class DiscordMessageRemovalPort implements IMessageRemovalPort {
  constructor(private readonly client: Client) {}

  async delete(channelId: string, messageId: string): Promise<void> {
    const channel = await this.client.channels.fetch(channelId);
    if (!channel || (channel.type !== ChannelType.GuildText && !channel.isThread())) return;
    await (channel as TextChannel).messages.delete(messageId).catch(() => undefined);
  }
}

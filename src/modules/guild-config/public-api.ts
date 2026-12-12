import type { Result } from "../../shared-kernel/result.ts";

export type GuildSettings = {
  guildId: string;
  rpChannelBlacklist: string[];
  rpChannelWhitelist: string[];
  oocPrefixes: string[];
  maxActiveNpcs: number;
  moderatorRoleId: string | null;
};

export interface IGuildConfigPublicApi {
  get(guildId: string): Promise<GuildSettings>;
  setModeratorRole(guildId: string, roleId: string | null): Promise<Result<void, string>>;
  setChannelBlacklist(guildId: string, channelIds: string[]): Promise<Result<void, string>>;
  setChannelWhitelist(guildId: string, channelIds: string[]): Promise<Result<void, string>>;
}

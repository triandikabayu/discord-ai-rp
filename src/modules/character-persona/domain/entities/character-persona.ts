import { err, ok, type Result } from "../../../../shared-kernel/result.ts";
import type { ProxyTag } from "../value-objects/proxy-tag.ts";

export type CharacterPersonaProps = {
  id: string;
  guildId: string;
  ownerId: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string;
  tags: ProxyTag[];
  version: number;
};

export class CharacterPersona {
  private constructor(private readonly props: CharacterPersonaProps) {}

  static create(props: CharacterPersonaProps): Result<CharacterPersona, string> {
    if (!props.displayName.trim()) return err("Display name cannot be empty");
    if (props.displayName.length > 80) return err("Display name max 80 characters");
    return ok(new CharacterPersona(props));
  }

  get id(): string {
    return this.props.id;
  }

  get guildId(): string {
    return this.props.guildId;
  }

  get ownerId(): string {
    return this.props.ownerId;
  }

  get displayName(): string {
    return this.props.displayName;
  }

  get avatarUrl(): string | null {
    return this.props.avatarUrl;
  }

  get bio(): string {
    return this.props.bio;
  }

  get tags(): readonly ProxyTag[] {
    return this.props.tags;
  }

  get version(): number {
    return this.props.version;
  }
}

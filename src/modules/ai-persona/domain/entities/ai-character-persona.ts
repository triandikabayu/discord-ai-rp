import { err, ok, type Result } from "../../../../shared-kernel/result.ts";
import type { BehaviorProfile } from "../value-objects/behavior-profile.ts";

export type AiCharacterPersonaProps = {
  id: string;
  guildId: string;
  name: string;
  avatarUrl: string | null;
  sourceUrl: string | null;
  profile: BehaviorProfile;
  loreChunkCount: number;
  version: number;
  mode?: "ACTIVE" | "PASSIVE" | undefined;
};

export class AiCharacterPersona {
  private constructor(private readonly props: AiCharacterPersonaProps) {}

  static create(props: AiCharacterPersonaProps): Result<AiCharacterPersona, string> {
    if (!props.name.trim()) return err("AI character name cannot be empty");
    if (props.name.length > 80) return err("AI character name max 80 characters");
    return ok(new AiCharacterPersona(props));
  }

  get id(): string {
    return this.props.id;
  }

  get guildId(): string {
    return this.props.guildId;
  }

  get name(): string {
    return this.props.name;
  }

  get avatarUrl(): string | null {
    return this.props.avatarUrl;
  }

  get sourceUrl(): string | null {
    return this.props.sourceUrl;
  }

  get profile(): BehaviorProfile {
    return this.props.profile;
  }

  get loreChunkCount(): number {
    return this.props.loreChunkCount;
  }

  get mode() {
    return this.props.mode;
  }

  get version(): number {
    return this.props.version;
  }
}

export type SessionBindingProps = {
  id: string;
  guildId: string;
  sessionKey: string;
  aiCharacterId: string;
  mode: "PASSIVE" | "ACTIVE";
};

export const MAX_AI_PER_SESSION = 3;

export class SessionBinding {
  private constructor(private readonly props: SessionBindingProps) {}

  static create(props: SessionBindingProps): Result<SessionBinding, string> {
    if (props.mode !== "PASSIVE" && props.mode !== "ACTIVE") {
      return err(`Invalid session binding mode: ${props.mode}`);
    }
    return ok(new SessionBinding(props));
  }

  get id(): string {
    return this.props.id;
  }

  get guildId(): string {
    return this.props.guildId;
  }

  get sessionKey(): string {
    return this.props.sessionKey;
  }

  get aiCharacterId(): string {
    return this.props.aiCharacterId;
  }

  get mode(): "PASSIVE" | "ACTIVE" {
    return this.props.mode;
  }
}

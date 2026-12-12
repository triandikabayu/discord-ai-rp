import type { IAiCharacterRepository } from "../../domain/repositories/ai-character.repository.ts";

export type BehaviorProfileInspection = {
  aiCharacterId: string;
  name: string;
  avatarUrl: string | null;
  sourceUrl: string | null;
  coreIdentity: string;
  worldviewAndRelationships: string;
  speechStyle: string;
  actionMannerisms: string;
  fewShotExamples: { context: string; dialogue: string }[];
  inCharacterBoundaries: string;
  loreChunkCount: number;
};

export class InspectBehaviorProfileHandler {
  constructor(private readonly repo: IAiCharacterRepository) {}

  async execute(guildId: string, name: string): Promise<BehaviorProfileInspection | null> {
    const character = await this.repo.findByName(guildId, name);
    if (!character) return null;
    const p = character.profile;
    return {
      aiCharacterId: character.id,
      name: character.name,
      avatarUrl: character.avatarUrl,
      sourceUrl: character.sourceUrl,
      coreIdentity: p.coreIdentity,
      worldviewAndRelationships: p.worldviewAndRelationships,
      speechStyle: p.speechStyle,
      actionMannerisms: p.actionMannerisms,
      fewShotExamples: [...p.fewShotExamples],
      inCharacterBoundaries: p.inCharacterBoundaries,
      loreChunkCount: character.loreChunkCount,
    };
  }
}

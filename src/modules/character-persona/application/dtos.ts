export type CharacterTagCandidate = {
  characterId: string;
  displayName: string;
  avatarUrl: string | null;
  tag: { prefix: string | null; suffix: string | null };
};

export type CharacterSummary = {
  characterId: string;
  displayName: string;
  avatarUrl: string | null;
};

export type CreateCharacterInput = {
  guildId: string;
  ownerId: string;
  displayName: string;
  avatarUrl?: string | undefined;
  bio: string;
  proxyTag: { prefix: string | null; suffix: string | null };
};

export type CreateCharacterOutput = { characterId: string };

export type UpdateCharacterInput = {
  guildId: string;
  ownerId: string;
  characterId: string;
  displayName?: string;
  avatarUrl?: string | null;
  bio?: string;
  proxyTag?: { prefix: string | null; suffix: string | null };
};

export type CharacterListView = {
  characterId: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string;
  tag: { prefix: string | null; suffix: string | null } | null;
};

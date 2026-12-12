export type FetchedLore = {
  biographyText: string;
  quotes: string[];
  sourceUrl: string | null;
};

export interface ILoreFetcherPort {
  fetchCharacterLore(name: string, url?: string): Promise<FetchedLore>;
}

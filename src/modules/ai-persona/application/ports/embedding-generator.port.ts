export interface IEmbeddingGeneratorPort {
  readonly dimensions: number;
  embed(texts: string[]): Promise<number[][]>;
}

import type { IEmbeddingGeneratorPort } from "../../application/ports/embedding-generator.port.ts";

export class LocalEmbeddingAdapter implements IEmbeddingGeneratorPort {
  private readonly baseUrl: string;

  constructor(baseUrl: string, readonly model: string, readonly dimensions: number, private readonly apiKey?: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, "").endsWith("/v1") ? baseUrl.replace(/\/+$/, "") : `${baseUrl.replace(/\/+$/, "")}/v1`;
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const res = await fetch(`${this.baseUrl}/embeddings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
      },
      body: JSON.stringify({ model: this.model, input: texts }),
    });
    if (!res.ok) {
      throw new Error(`Embedding request failed: ${res.status} ${await res.text()}`);
    }
    const body = (await res.json()) as { error?: unknown; data?: { embedding: number[]; index: number }[] };
    if (body.error) {
      throw new Error(`Embedding request failed: ${String(body.error)}`);
    }
    const data = [...(body.data ?? [])].sort((a, b) => a.index - b.index);
    if (data.length !== texts.length || data.some((d) => !Array.isArray(d.embedding) || d.embedding.length === 0)) {
      throw new Error(`Embedding model bermasalah: diminta ${texts.length} vektor, dapat ${data.length}. Cek model embedding di LM Studio (${this.model}).`);
    }
    return data.map((d) => d.embedding);
  }
}

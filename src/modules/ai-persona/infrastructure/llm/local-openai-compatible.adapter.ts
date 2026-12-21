import type { ILlmCompletionPort, LlmMessage } from "../../application/ports/llm-completion.port.ts";

const THINK_BLOCK = /<think[^>]*>[\s\S]*?<\/think[^>]*>/gi;
const CHANNEL_MARKER = /<\|?channel\|?>/gi;
const SPECIAL_TOKEN = /<\|[^>]*\|?>/g;

export function stripReasoning(text: string): string {
  let out = text.replace(THINK_BLOCK, "");
  const markers = out.match(CHANNEL_MARKER);
  if (markers) {
    const last = markers[markers.length - 1]!;
    out = out.slice(out.lastIndexOf(last) + last.length);
  }
  out = out.replace(SPECIAL_TOKEN, "").replace(/<\/?channel>/g, "").replace(/^\s*thought\s*/i, "");
  return out.trim();
}

export class LocalOpenAiCompatibleAdapter implements ILlmCompletionPort {
  private readonly baseUrl: string;

  constructor(baseUrl: string, readonly model: string, private readonly apiKey?: string, private readonly timeout = 120000) {
    this.baseUrl = baseUrl.replace(/\/+$/, "").endsWith("/v1") ? baseUrl.replace(/\/+$/, "") : `${baseUrl.replace(/\/+$/, "")}/v1`;
  }

  private headers(): Record<string, string> {
    return {
      "Content-Type": "application/json",
      ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
    };
  }

  private request(messages: LlmMessage[], maxTokens: number, temperature: number, responseFormat?: object): Promise<Response> {
    return fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      signal: AbortSignal.timeout(this.timeout),
      headers: this.headers(),
      body: JSON.stringify({
        model: this.model,
        messages,
        max_tokens: maxTokens,
        temperature,
        ...(responseFormat ? { response_format: responseFormat } : {}),
      }),
    });
  }

  async complete(messages: LlmMessage[], maxTokens: number, jsonSchema?: object, temperature = 0.8): Promise<string> {
    let res = await this.request(messages, maxTokens, temperature, jsonSchema ? { type: "json_schema", json_schema: { name: "response", strict: true, schema: jsonSchema } } : undefined);

    if (!res.ok && jsonSchema) {
      const errorText = await res.text();
      if (/response_format|json_schema/i.test(errorText)) {
        res = await this.request(messages, maxTokens, temperature);
      } else {
        throw new Error(`LLM request failed: ${res.status}`);
      }
    }

    if (!res.ok) {
      throw new Error(`LLM request failed: ${res.status}`);
    }
    const body = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[] };
    const choice = body.choices?.[0];
    const content = stripReasoning(choice?.message?.content ?? "");
    if (!content.trim()) {
      throw new Error(`LLM returned empty content after reasoning-strip (finish_reason: ${choice?.finish_reason ?? "unknown"}). Model mungkin memakai semua token untuk reasoning.`);
    }
    return content;
  }
}

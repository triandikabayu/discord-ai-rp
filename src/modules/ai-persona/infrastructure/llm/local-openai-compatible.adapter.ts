import type { ILlmCompletionPort, LlmMessage } from "../../application/ports/llm-completion.port.ts";

export class LocalOpenAiCompatibleAdapter implements ILlmCompletionPort {
  private readonly baseUrl: string;

  constructor(baseUrl: string, readonly model: string, private readonly apiKey?: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, "").endsWith("/v1") ? baseUrl.replace(/\/+$/, "") : `${baseUrl.replace(/\/+$/, "")}/v1`;
  }

  private headers(): Record<string, string> {
    return {
      "Content-Type": "application/json",
      ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
    };
  }

  private request(messages: LlmMessage[], maxTokens: number, responseFormat?: object): Promise<Response> {
    return fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        model: this.model,
        messages,
        max_tokens: maxTokens,
        temperature: 0.8,
        ...(responseFormat ? { response_format: responseFormat } : {}),
      }),
    });
  }

  async complete(messages: LlmMessage[], maxTokens: number, jsonSchema?: object): Promise<string> {
    let res = await this.request(messages, maxTokens, jsonSchema ? { type: "json_schema", json_schema: { name: "response", strict: true, schema: jsonSchema } } : undefined);

    if (!res.ok && jsonSchema) {
      const errorText = await res.text();
      if (/response_format|json_schema/i.test(errorText)) {
        res = await this.request(messages, maxTokens);
      } else {
        throw new Error(`LLM request failed: ${res.status} ${errorText}`);
      }
    }

    if (!res.ok) {
      throw new Error(`LLM request failed: ${res.status} ${await res.text()}`);
    }
    const body = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[] };
    const choice = body.choices?.[0];
    const content = choice?.message?.content ?? "";
    if (!content.trim()) {
      throw new Error(`LLM returned empty content (finish_reason: ${choice?.finish_reason ?? "unknown"}). Cek context window / model di LM Studio.`);
    }
    return content;
  }
}

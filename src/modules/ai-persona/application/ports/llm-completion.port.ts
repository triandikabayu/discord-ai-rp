export type LlmMessage = { role: "system" | "user" | "assistant"; content: string };

export interface ILlmCompletionPort {
  readonly model: string;
  complete(messages: LlmMessage[], maxTokens: number, jsonSchema?: object): Promise<string>;
}

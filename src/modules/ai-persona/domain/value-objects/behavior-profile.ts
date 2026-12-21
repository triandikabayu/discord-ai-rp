import { z } from "zod";
import { err, ok, type Result } from "../../../../shared-kernel/result.ts";

const voiceFields = {
  vocabulary: z.string(), pronounStyle: z.string(), humorStyle: z.string(), sentenceRhythm: z.string(),
  emotionalExpression: z.string(), socialBehavior: z.string(), conflictResponse: z.string(), forbiddenPatterns: z.string(),
};

export const behaviorProfileSchema = z.object({
  coreIdentity: z.string().min(1),
  worldviewAndRelationships: z.string().min(1),
  speechStyle: z.string().min(1),
  voice: z.object(voiceFields).optional(),
  actionMannerisms: z.string().min(1),
  fewShotExamples: z
    .array(z.object({ context: z.string(), dialogue: z.string() }))
    .min(5)
    .max(8),
  inCharacterBoundaries: z.string().min(1),
});

export type BehaviorProfileProps = z.infer<typeof behaviorProfileSchema>;

export const behaviorProfileJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    voice: {
      type: "object", additionalProperties: false,
      properties: Object.fromEntries(Object.keys(voiceFields).map(key => [key, { type: "string" }])),
      required: Object.keys(voiceFields),
    },
    coreIdentity: { type: "string" },
    worldviewAndRelationships: { type: "string" },
    speechStyle: { type: "string" },
    actionMannerisms: { type: "string" },
    fewShotExamples: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { context: { type: "string" }, dialogue: { type: "string" } },
        required: ["context", "dialogue"],
      },
      minItems: 5,
      maxItems: 8,
    },
    inCharacterBoundaries: { type: "string" },
  },
  required: [
    "coreIdentity",
    "worldviewAndRelationships",
    "speechStyle",
    "voice",
    "actionMannerisms",
    "fewShotExamples",
    "inCharacterBoundaries",
  ],
} as const;

export class BehaviorProfile {
  private constructor(private readonly props: BehaviorProfileProps) {}

  static create(props: BehaviorProfileProps): Result<BehaviorProfile, string> {
    const parsed = behaviorProfileSchema.safeParse(props);
    if (!parsed.success) {
      return err(`Invalid behavior profile: ${parsed.error.issues[0]?.message ?? "unknown"}`);
    }
    return ok(new BehaviorProfile(parsed.data));
  }

  static fromRawJson(text: string): Result<BehaviorProfile, string> {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return err("LLM did not return valid JSON");
    }
    return BehaviorProfile.create(raw as BehaviorProfileProps);
  }

  get coreIdentity(): string {
    return this.props.coreIdentity;
  }

  get worldviewAndRelationships(): string {
    return this.props.worldviewAndRelationships;
  }

  get speechStyle(): string {
    return this.props.speechStyle;
  }

  get actionMannerisms(): string {
    return this.props.actionMannerisms;
  }

  get fewShotExamples(): readonly { context: string; dialogue: string }[] {
    return this.props.fewShotExamples;
  }

  get inCharacterBoundaries(): string {
    return this.props.inCharacterBoundaries;
  }

  toJSON(): BehaviorProfileProps {
    return structuredClone(this.props);
  }
}

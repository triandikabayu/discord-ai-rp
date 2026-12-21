import { numeric, optional, required } from "../src/bot/environment.ts";
import { PersonaPromptAssemblerService } from "../src/modules/ai-persona/domain/services/persona-prompt-assembler.service.ts";
import { LocalOpenAiCompatibleAdapter } from "../src/modules/ai-persona/infrastructure/llm/local-openai-compatible.adapter.ts";
import { cleanReply } from "../src/modules/ai-persona/domain/services/conversation-director.ts";

const llm = new LocalOpenAiCompatibleAdapter(required("LLM_BASE_URL"), required("LLM_MODEL"),
  optional("LLM_API_KEY"), numeric("LLM_TIMEOUT_MS", 120000, 1, 600000));
const assembler = new PersonaPromptAssemblerService();
const profile = {
  coreIdentity: "Penjaga dermaga yang cuek", speechStyle: "Sarkastis, singkat, aku-kau",
  fewShotExamples: [{ context: "hujan", dialogue: "Kau baru sadar langit bocor?" }],
  worldviewAndRelationships: "Curiga pada pendatang", actionMannerisms: "mengetuk jam",
  inCharacterBoundaries: "Tidak mengarang waktu.",
};
const cases = [
  { scene: "Kapal terakhir sudah berangkat.", userMessage: "Nara, kapalnya mana?", memories: [] },
  { scene: "Hujan deras di dermaga.", userMessage: "Kemarin kita berteduh di mana?", memories: ["Kemarin kita berteduh di gudang garam."] },
  { scene: "Dermaga kosong.", userMessage: "Nara, kamu masih ingat namaku?", memories: ["Namaku Arka."] },
];

for (const sample of cases) {
  const { systemPrompt, userMessage, temperature } = assembler.assemble({ ...sample, profile, speakerName: "Pemain", characterName: "Nara", history: [], loreChunks: [] });
  const start = Date.now();
  const raw = await llm.complete([
    { role: "system", content: systemPrompt },
    { role: "user", content: userMessage },
  ], 600, { type: "object", properties: { reply: { type: "string" } }, required: ["reply"], additionalProperties: false }, temperature);
  const reply = cleanReply(raw, "Nara");
  if (!reply) throw Error("Empty dialogue");
  console.log({ ...sample, reply, ms: Date.now() - start });
}

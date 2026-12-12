# 05. Agentic Coding Execution Playbook (RP Chat & AI Persona Bot)

Setiap kali pengguna meminta pembuatan fitur baru, AI Agent wajib mengeksekusi tahapan berikut secara berurutan. Jangan langsung menulis kode di `messageCreate` atau `SlashCommandBuilder`.

## Tahap 1: RP Feature & Architectural Mapping (Planning)
Sebelum membuat file apa pun, tuliskan rencana singkat yang mencakup:
1. **Target Bounded Context:** Di modul mana fitur ini berada (`character-persona`, `proxy-messaging`, `scene-session`, `ai-persona`)?
2. **Domain Rules & Invariants:** Apa aturan bisnisnya (prioritas *proxy tag*, *OOC bypass*, token budget prompt, isolasi `SessionKey`, anti-loop AI)?
3. **Use Cases & Ports:** Daftar Command/Query serta interface eksternal apa yang dibutuhkan (`IWebhookDispatcherPort`, `ILoreFetcherPort`, `ILlmCompletionPort`, `IInferenceQueuePort`)?
4. **Discord Touchpoints:** Apakah dipicu oleh `messageCreate`, `ProxiedMessageSentEvent`, Slash Command (`/char`, `/npc`), Context Menu, atau Modal?

## Tahap 2: Implementasi Domain & Application (Inside-Out)
Bangun logika murni tanpa mengimpor `discord.js`, Drizzle ORM, maupun HTTP/LLM SDK:

- **Step 2.1 — Domain Layer (`domain/`):**
  - Buat/perbarui *Value Objects* (`ProxyTag`, `SessionKey`, `BehaviorProfile`, `AvatarUrl`).
  - Buat/perbarui *Aggregate Root* (`CharacterPersona`, `AiCharacterPersona`) dan *business methods*-nya.
  - Buat/perbarui *Domain Services* (`ProxyTagMatcherService`, `PersonaPromptAssemblerService`).
  - Definisikan *Repository Interface* di `domain/repositories/`.
- **Step 2.2 — Application Layer (`application/`):**
  - Buat Input & Output DTOs (tipe primitif/plain object).
  - Definisikan *Infrastructure Ports* di `application/ports/`.
  - Implementasikan *Use Case Handler* (`SendProxiedMessageHandler`, `SummonAndLearnCharacterHandler`, `GenerateCharacterReplyHandler`).

## Tahap 3: Implementasi Infrastructure & Discord Presentation
- **Step 3.1 — Infrastructure Layer (`infrastructure/`):**
  - Buat/perbarui skema Drizzle ORM (`pgSchema` + `pgvector`) dan jalankan `pnpm db:generate`.
  - Buat *Data Mapper* (`toDomain` dan `toPersistence`).
  - Implementasikan *Repository* (PostgreSQL/`pgvector`/Redis), *WebhookPoolAdapter*, *Wiki/Web Scraper Adapter*, serta *Local LLM Adapter* (Gemma 4 12B) + *Inference Queue*.
- **Step 3.2 — Discord Presentation Layer (`presentation/discord/`):**
  - Buat **Presenter** (`presenters/`) untuk merakit `EmbedBuilder` dan `ActionRowBuilder`.
  - Buat/perbarui listener `events/`, `subscribers/`, `commands/` (`/char`, `/proxy`, `/npc`), `context-menus/`, atau `modals/` dengan validasi Zod.

## Tahap 4: Verifikasi & Definition of Done (DoD)
Sebelum menyatakan tugas selesai, AI Agent wajib memverifikasi:
- [ ] **Unit Test Domain (Vitest):** `ProxyTagMatcherService` (tag collision, prioritas tag, *OOC bypass*), `SessionKey` normalization, dan `PersonaPromptAssemblerService` (batas token) teruji tanpa mocking Discord/LLM.
- [ ] **Integration Test Use Case (Vitest):** Alur `SummonAndLearnCharacterUseCase` dan `GenerateCharacterReplyUseCase` teruji menggunakan mock `ILoreFetcherPort` & `ILlmCompletionPort`.
- [ ] **Dependency Check:** Tidak ada impor `discord.js`, `drizzle-orm`, atau HTTP/LLM client di dalam folder `domain/` maupun `application/`.
- [ ] **Type Safety:** Kompilasi `pnpm typecheck` berjalan tanpa error atau penggunaan `any`.

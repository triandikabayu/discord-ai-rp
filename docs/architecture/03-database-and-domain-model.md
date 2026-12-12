# 03. Tactical DDD & Database Architecture (Proxy, Webhooks & pgvector)

## 1. Aturan Pemodelan Domain (Tactical DDD)
- **Aggregate Roots & Entities:**
  - `CharacterPersona` (`character-persona`): Memiliki identitas unik (`id`), dimiliki oleh `DiscordUserId` dalam `GuildId`. Mengelola daftar `ProxyTag`, `displayName`, `avatarUrl`, dan bio.
  - `ProxiedMessageRecord` (`proxy-messaging`): Mencatat hubungan antara pesan yang dikirim webhook (`webhookMessageId`) dengan pemilik aslinya (`authorId`), `characterId`, dan `sessionKey`.
  - `AiCharacterPersona` (`ai-persona`): Menyimpan profil karakter AI hasil *distillation* (`BehaviorProfile`), `avatarUrl`, dan daftar `SessionKey` tempat karakter tersebut sedang aktif.
- **Value Objects (Immutable & Self-Validating):**
  - `SessionKey`: Membungkus `{ guildId: string; channelId: string; threadId?: string }` dan menormalisasinya menjadi string deterministik `guildId:channelId` atau `guildId:channelId:threadId`. Menjamin isolasi penuh antar-ruang RP.
  - `ProxyTag`: Menyimpan `{ prefix: string | null; suffix: string | null }` dengan method `matches(rawContent)` dan `stripTags(rawContent)`.
  - `BehaviorProfile`: Objek *immutable* hasil ekstraksi LLM berisi `{ coreIdentity, worldview, speechStyle, mannerisms, fewShotExamples, boundaries }`.
  - `AvatarUrl`: Validasi protokol `https://` yang kompatibel dengan syarat avatar Discord Webhook.
- **Domain Services:**
  - `ProxyTagMatcherService`: Mengecek apakah pesan adalah **OOC** (`((...))` atau `//...`), lalu mencocokkan *ProxyTag* paling spesifik (prioritas panjang tag).
  - `PersonaPromptAssemblerService`: Merakit *System Prompt* terstruktur dari `BehaviorProfile`, potongan `LoreChunk` hasil RAG, dan riwayat percakapan terakhir dalam batas anggaran token (*token budget*).

## 2. Alur Pemrosesan Pesan & Data Mapper Pattern

```mermaid
flowchart LR
    Msg["Discord messageCreate / Event"] -->|Extract Primitive Payload| InputDTO["Application Input DTO"]
    InputDTO --> UseCase["Use Case (Proxy / AI Reply)"]
    UseCase -->|Pure Domain Logic| DomainSvc["TagMatcher / PromptAssembler"]
    UseCase -->|External Ports| InfraPort["Webhook / Local LLM / RAG"]
    UseCase -->|Persistence Port| RepoImpl["Drizzle / pgvector / Redis"]
    RepoImpl <-->|Data Mapper| DBModel["Drizzle $inferSelect"]
```

## 3. Standar Desain Database (PostgreSQL 16 + `pgvector`) & Redis
1. **Multi-Server & Multi-Session Isolation:**
   - Semua tabel entitas wajib memiliki kolom `guild_id` (`varchar(32)`).
   - Pengikatan karakter AI ke channel/thread disimpan pada tabel `ai_persona.session_bindings` dengan kolom `session_key` (`varchar(100)`) sebagai kunci isolasi.
2. **Foreign Key Antar-Context:** **DILARANG** membuat `FOREIGN KEY` lintas *Bounded Context* di level SQL. Simpan referensi ID saja (`character_id UUID NOT NULL`).
3. **Audit & Optimistic Locking Columns:** Tabel utama (`character_personas`, `ai_characters`, `scene_sessions`) wajib memiliki:
   - `id`: `uuid` (UUIDv7) sebagai Primary Key
   - `guild_id`: `varchar(32)`, `notNull()`
   - `created_at`: `timestamp` with timezone, default `now()`, `notNull()`
   - `updated_at`: `timestamp` with timezone, `notNull()`
   - `deleted_at`: `timestamp` with timezone, nullable (soft delete)
   - `version`: `integer`, default `1`, `notNull()`
4. **Vector Storage (`pgvector`) untuk Lore Karakter AI:**
   - Tabel `ai_persona.lore_embeddings` menyimpan `id`, `ai_character_id`, `chunk_text`, `source_url`, dan kolom `embedding` bertipe `vector(768)` (untuk `nomic-embed-text`) atau `vector(384)` (untuk `bge-small`).
   - Wajib membuat indeks **HNSW** (`using hnsw (embedding vector_cosine_ops)`) agar pencarian kemiripan lore berjalan dalam hitungan milidetik.
5. **Strategi Penyimpanan Redis (Low-Latency & Multi-Session):**
   - `webhook:channel:<channelId>` -> Cache `{ id, token }` webhook aktif milik bot (mengatasi batas 15 webhook/channel Discord).
   - `autoproxy:<sessionKey>:<userId>` -> Status `AutoProxyMode` (`OFF`, `LATCH`, `STICKY`) dan `activeCharacterId` pemain di sesi tersebut.
   - `attribution:<webhookMessageId>` -> Cache kepemilikan pesan proxy untuk fitur *Context Menu* (Edit/Delete/Who Posted).
   - `session:history:<sessionKey>` -> *Sliding window* Redis List berisi 20 giliran percakapan terakhir (`JSON`) khusus untuk sesi tersebut, dengan TTL otomatis (misal: 24 jam).

## 4. Konvensi ORM & Database (Drizzle ORM + PostgreSQL)

### Struktur & Naming Schema
- File skema ORM diletakkan di `infrastructure/persistence/schemas/<context>.schema.ts`.
- Gunakan `pgSchema("<context>")` untuk memisahkan namespace tabel antar-modul (`persona`, `proxy`, `ai_persona`, `scene`, `guild_config`).
- Ekspor tipe `$inferSelect` dan `$inferInsert` khusus untuk dipakai oleh **Data Mapper** (`infrastructure/mappers/`). Dilarang mengimpor tipe tabel Drizzle di Domain maupun Application Layer.

### Unit of Work & Transaksi
- Gunakan `db.transaction(async (tx) => { ... })` saat menyimpan `AiCharacterPersona` beserta seluruh batch `lore_embeddings`-nya, atau `CharacterPersona` beserta daftar `ProxyTag`-nya.
- **Migrasi:** Setiap perubahan file `.schema.ts` wajib diikuti perintah `pnpm db:generate` dan dijalankan via `pnpm db:migrate`.

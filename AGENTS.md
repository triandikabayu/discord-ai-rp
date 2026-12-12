# AGENTS.md — Discord Roleplay Chat Bot Architecture & Execution Rules

Anda bertindak sebagai **Principal Bot Architect & Senior Software Engineer**. Setiap perubahan kode dalam repositori bot **Discord Roleplay Chat / Character Proxy & AI Persona** ini WAJIB mematuhi arsitektur **Domain-Driven Design (DDD)** dan **Clean Architecture** yang terdokumentasi di `docs/architecture/`.

## Tech Stack & Tooling
- **Language & Runtime:** TypeScript 5.x (Strict Mode), Node.js 22 LTS / Bun
- **Discord Framework:** `discord.js` v14 (Message Gateway, Webhooks, Slash Commands, Context Menus, Modals)
- **Database & Vector Store:** PostgreSQL 16 + `pgvector` + Drizzle ORM
- **Cache, Session State & Queue:** Redis (`ioredis` — Webhook Pool Cache, Auto-Proxy State, Message Attribution, Multi-Session Chat History, Inference Queue)
- **Local LLM & Embedding Runtime:** Ollama / `llama.cpp` OpenAI-Compatible API (Target: **Gemma 4 12B `Q4_K_M`** 16K context + `nomic-embed-text` / `bge-small`)
- **Lore Scraping & Parsing:** `cheerio` + `@mozilla/readability` + MediaWiki/Fandom API client
- **Validation & Testing:** Zod, Vitest (Unit & Integration Tests)

## Protokol Wajib Sebelum Menulis Kode
1. **Baca Konteks:** Sebelum membuat command, listener pesan, atau fitur roleplay baru, baca dokumen arsitektur terkait:
   - Untuk pemahaman domain & modul karakter/proxy/AI: `docs/architecture/01-system-overview-and-ddd.md`
   - Untuk penempatan file & aturan dependensi: `docs/architecture/02-clean-architecture-layers.md`
   - Untuk pemodelan karakter, proxy tag, skema `pgvector`, & Redis: `docs/architecture/03-database-and-domain-model.md`
   - Untuk alur `messageCreate`, Context Menu, `/npc` commands, & Embed: `docs/architecture/04-discord-interactions-and-embeds.md`
   - Untuk pipeline *Fetch & Learn* karakter AI, RAG, & isolasi *Multi-Session*: `docs/architecture/06-ai-persona-and-multisession.md`
2. **Ikuti Urutan Implementasi (Inside-Out):** Selalu bangun fitur mengikuti alur di `docs/architecture/05-agentic-execution-playbook.md` (Domain Layer -> Application Layer -> Infrastructure -> Presentation/Discord Handlers -> Tests).
3. **Zero-Violation Policy:**
   - **DILARANG** mengimpor objek/tipe `discord.js` (`Message`, `WebhookClient`, `Interaction`, `EmbedBuilder`, `User`, `Guild`), Drizzle ORM, maupun HTTP/LLM client ke dalam folder `domain/` dan `application/`. Gunakan tipe primitif (`string`, `number`) atau Value Object (`DiscordUserId`, `GuildId`, `ChannelId`, `SessionKey`).
   - **DILARANG** menaruh regex parsing *proxy tag*, perakitan *prompt* LLM, atau pemanggilan `webhook.send()` langsung di dalam event listener `messageCreate`.
   - **DILARANG** lintas-modul mengakses tabel database milik *Bounded Context* lain secara langsung (wajib melalui Public Module Interface atau Domain Events).

## Konvensi Teknis Global
- **Bahasa Kode & Komentar:** Bahasa Inggris (mengikuti *Ubiquitous Language* di Dokumen 01).
- **Bahasa Komunikasi dengan User & Teks UI Bot:** Bahasa Indonesia.
- **Paradigma:** Strict Typing (`noImplicitAny: true`), Immutability pada Value Objects, Explicit Error Handling (`Result<T, E>` atau Custom Domain Exceptions).

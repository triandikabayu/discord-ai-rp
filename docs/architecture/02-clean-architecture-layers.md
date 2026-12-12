# 02. Clean Architecture Layers & Bot Directory Structure

## 1. The Dependency Rule & Stack Mapping
Ketergantungan kode **HANYA boleh mengarah ke dalam**. Lapisan Domain tidak boleh bergantung pada `discord.js`, Webhook API, Ollama/`llama.cpp`, Redis, maupun Drizzle ORM.

```mermaid
flowchart TB
    subgraph Outer ["4. Infrastructure & Frameworks (discord.js, Webhooks, Drizzle, pgvector, Redis, Gemma 4 12B)"]
        subgraph Interface ["3. Interface Adapters (Event Listeners, Context Menus, Presenters, LLM/Wiki Adapters)"]
            subgraph App ["2. Application Layer (Use Cases: ProxyMessage, SummonAndLearn, GenerateReply, Ports)"]
                Domain["1. Domain Layer (CharacterPersona, AiCharacterPersona, SessionKey, PromptAssembler)"]
            end
        end
    end
    Outer --> Interface --> App --> Domain
```

| Lapisan Arsitektur | Tech Stack | Tanggung Jawab & Batasan |
| :--- | :--- | :--- |
| **1. Domain Layer** | Pure TypeScript | Aturan deteksi *proxy tag*, validasi bentrok tag, filter OOC, perakitan *prompt* karakter, & isolasi `SessionKey`. **Zero external dependencies.** |
| **2. Application Layer** | TypeScript Interfaces | Orkestrasi Use Case (*SendProxiedMessage*, *SummonAndLearnCharacter*, *GenerateCharacterReply*), kontrak *Ports*. |
| **3. Infrastructure Layer** | Drizzle ORM, PostgreSQL + `pgvector`, Redis, `discord.js` WebhookClient, Ollama/`llama.cpp`, `cheerio` | Manajemen *Webhook Pool*, penyimpanan *Attribution* & *Session History* di Redis, vektor lore di `pgvector`, & adapter LLM lokal. |
| **4. Presentation Layer** | `discord.js` v14, Zod | Listener `messageCreate`, Slash Commands (`/char`, `/proxy`, `/npc`, `/scene`), **Message Context Menus**, Modals, & Embed Presenters. |

## 2. Struktur Direktori Bot Roleplay Chat & AI

```text
src/
├── shared-kernel/                     # Base Entity, ValueObject (DiscordUserId, GuildId, ChannelId, SessionKey), Result<T,E>
├── bot/                               # Bootstrap discord.js Client, Gateway Intents, Event & Command Loader
└── modules/
    ├── character-persona/             # CRUD Profil Karakter Pemain & Proxy Tags
    ├── proxy-messaging/               # Mesin Pencegat Chat, Webhook Dispatch & Attribution
    ├── scene-session/                 # Manajemen Thread/Channel RP & Ekspor Transkrip
    └── ai-persona/                    # Fetch & Learn Karakter AI, RAG Lore & Multi-Session Reply
        ├── domain/                    # LAYER 1: Pure AI Persona & Prompt Logic
        │   ├── entities/              # AiCharacterPersona, SessionBinding
        │   ├── value-objects/         # BehaviorProfile, SpeechStyle, DialogueExample, LoreChunk
        │   ├── events/                # AiCharacterSummoned, AiCharacterReplied
        │   ├── repositories/          # IAiCharacterRepository, ILoreEmbeddingRepository
        │   └── services/              # PersonaPromptAssemblerService, AntiLoopGuardService
        ├── application/               # LAYER 2: Use Cases & Ports
        │   ├── commands/              # SummonAndLearnCharacterHandler, GenerateCharacterReplyHandler, DismissCharacterHandler
        │   ├── queries/               # ListActiveSessionCharactersHandler, InspectBehaviorProfileHandler
        │   ├── dtos/                  # SummonCharacterInputDTO, BehaviorProfileDTO, ChatTurnDTO
        │   └── ports/                 # ILoreFetcherPort, ILlmCompletionPort, IEmbeddingGeneratorPort, ISessionHistoryPort, IInferenceQueuePort
        ├── infrastructure/            # LAYER 3 & 4: Local LLM, Scrapers & Vector Persistence
        │   ├── persistence/
        │   │   ├── schemas/           # Drizzle pgSchema("ai_persona") & pgvector tables
        │   │   └── repositories/      # DrizzlePgVectorRepository, RedisSessionHistoryRepository
        │   ├── llm/                   # LocalOpenAiCompatibleAdapter (Gemma 4 12B), LocalEmbeddingAdapter, InMemoryInferenceQueue
        │   ├── scrapers/              # MediaWikiApiFetcher, WebReadabilityFetcher
        │   └── mappers/               # Konversi Domain Entity <-> Drizzle Model <-> DTO
        └── presentation/              # LAYER 3 & 4: Discord Interface
            └── discord/
                ├── commands/          # /npc summon, /npc train, /npc list, /npc dismiss
                ├── modals/            # Modal input lore manual / contoh dialog tambahan
                ├── presenters/        # EmbedBuilder kartu BehaviorProfile & status learning
                └── subscribers/       # Listener ProxiedMessageSentEvent & messageCreate untuk auto-reply AI
```

## 3. Prinsip Isolasi Infrastruktur
- **Thin Event Listener & Subscribers:** File di `presentation/discord/events/` dan `subscribers/` hanya mengekstrak payload primitif (`guildId`, `channelId`, `threadId`, `authorId`, `content`) dan membentuk `SessionKey`, lalu mendelegasikannya ke Use Case.
- **Webhook Pool & Unified Dispatch:** Baik `proxy-messaging` maupun `ai-persona` menggunakan port `IWebhookDispatcherPort` yang sama agar balasan karakter AI juga dikirim sebagai Webhook dengan nama dan avatar karakter yang dipelajari.

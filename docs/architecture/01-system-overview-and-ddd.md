# 01. System Overview & Strategic Domain-Driven Design (RP Chat & AI Persona Bot)

## 1. Visi & Topologi Sistem Bot
Bot dirancang sebagai **Roleplay Chat, Character Proxy & AI Persona Engine** berbasis **Modular Monolith**. Bot memiliki dua kapabilitas utama yang saling terintegrasi melalui **Discord Webhooks**:
1. **Player Character Proxy:** Mencegat pesan chat pemain yang memakai *proxy tag* (atau mode *auto-proxy*), menghapus pesan asli, lalu mengirimkannya ulang via Webhook atas nama karakter pemain.
2. **AI Character Persona (Multi-Session):** Pemain dapat memanggil karakter spesifik (`/npc summon <nama> [url]`), di mana bot akan mengambil data lore/wiki, mengekstrak gaya bicara dan kepribadian karakter menggunakan **Gemma 4 12B**, lalu memerankan karakter tersebut secara *in-character* di banyak channel/thread sekaligus secara terisolasi.

```mermaid
flowchart LR
    Discord["Discord Gateway & Webhooks\n(messageCreate, Context Menu, Slash Cmd)"]
    Router["Message & Interaction Router\n(Bot Filter, OOC Bypass, Zod Parser)"]
    
    subgraph BotCore ["Modular Monolith Bot Core (Node.js / TypeScript)"]
        BC_Persona["Character Persona Context\n(Profiles, Proxy Tags, Groups)"]
        BC_Proxy["Proxy Messaging Context\n(Tag Matcher, Webhook Dispatch, Edit/Delete)"]
        BC_AI["AI Persona & Multi-Session Context\n(Lore Fetcher, Behavior Distillation, RAG)"]
        BC_Scene["Scene & Session Context\n(Thread Binding, RP Transcripts)"]
        Bus["In-Memory / Redis Event Bus"]
    end
    
    DB[("PostgreSQL 16 + pgvector\n(Personas, Lore Embeddings, Attribution)")]
    Redis[("Redis\n(Webhook Cache, Session History, Queue)")]
    LLM["Local LLM Runtime (RTX 3060 12GB)\n(Gemma 4 12B Q4_K_M + Embed Model)"]
    Web["External Wiki / Web Lore"]

    Discord <-->|Gateway / REST| Router
    Router --> BC_Persona
    Router --> BC_Proxy
    Router --> BC_AI
    Router --> BC_Scene
    BC_Persona <-->|Domain Events| Bus
    BC_Proxy <-->|Domain Events| Bus
    BC_AI <-->|Domain Events| Bus
    BC_Persona --> DB
    BC_Proxy --> DB
    BC_Proxy --> Redis
    BC_AI --> DB
    BC_AI --> Redis
    BC_AI <--> LLM
    BC_AI --> Web
```

## 2. Strategic DDD: Bounded Contexts
Sistem dipecah menjadi beberapa *Bounded Context* yang otonom per server (`GuildId`):

| Bounded Context | Tipe Subdomain | Tanggung Jawab Utama | PostgreSQL Schema |
| :--- | :--- | :--- | :--- |
| **Character Persona** | **Core** | CRUD profil karakter (nama, avatar, bio, pronouns, warna), manajemen *Proxy Tags* (prefix/suffix), & pengelompokan karakter. | `persona` |
| **Proxy Messaging** | **Core** | Deteksi *proxy tag*, mode *Auto-Proxy* (Latch/Sticky), pengiriman pesan via Webhook, edit/hapus pesan proxy, & pelacakan penulis asli (*Attribution*). | `proxy` |
| **AI Persona & Multi-Session** | **Core** | *Fetch* data karakter (Wiki/URL/File), ekstraksi *BehaviorProfile* & *SpeechStyle*, RAG lore (`pgvector`), isolasi sesi per channel/thread, & antrean inferensi LLM. | `ai_persona` |
| **Scene & Session** | Supporting | Mengikat karakter aktif ke *Thread/Channel* tertentu, manajemen status *scene*, & ekspor transkrip log RP. | `scene` |
| **Server Config (Guild)** | Generic | Pengaturan per server (whitelist/blacklist channel RP, global OOC prefix, batas maksimal NPC aktif per channel, & role moderator). | `guild_config` |

### Aturan Komunikasi Antar-Context
- **Synchronous (Query/Command):** Menggunakan *Internal Module Facade* (`public-api.ts`) yang hanya menerima dan mengembalikan tipe primitif atau *Shared Kernel DTO* (contoh: `Proxy Messaging` meminta daftar *ProxyTag* milik user dari `Character Persona`).
- **Asynchronous (Side Effects):** Menggunakan *Domain Events* (contoh: `ProxiedMessageSentEvent` dipublikasikan oleh `Proxy Messaging`, lalu dikonsumsi oleh `AI Persona` untuk mengecek apakah ada karakter AI di sesi tersebut yang harus merespons dialog pemain).

## 3. Ubiquitous Language (Kamus Istilah Roleplay Chat & AI)
Gunakan istilah ini secara konsisten pada penamaan class, fungsi, variabel, tabel database, dan command:

- **Player:** Pengguna Discord (`DiscordUserId`) yang memiliki satu atau lebih karakter di sebuah server (`GuildId`).
- **CharacterPersona:** Identitas karakter fiksi milik *Player* yang memiliki nama tampilan (*Display Name*), *Avatar URL*, bio/lore, dan daftar *ProxyTag*.
- **ProxyTag:** Pola penanda teks yang terdiri dari `prefix` dan/atau `suffix` (contoh: `aya: teks`, `[teks]`, atau `> teks`) untuk memicu pengiriman pesan sebagai karakter tertentu.
- **AutoProxyMode:** Mode pengiriman otomatis tanpa mengetik *ProxyTag* setiap kali mengirim pesan (`OFF`, `LATCH` mengikuti karakter terakhir dipakai, atau `STICKY` terkunci pada satu karakter di channel/thread tertentu).
- **OOC (Out-of-Character):** Pesan di luar peran karakter (misal diawali `//` atau dibungkus `((...))`) yang wajib dilewati (*bypass*) oleh mesin proxy maupun AI NPC agar tetap diperlakukan sebagai obrolan pemain asli.
- **AiCharacterPersona:** Karakter AI/NPC yang memiliki `BehaviorProfile` (kepribadian, gaya bicara, *few-shot dialogue anchors*) dan `LoreChunk` embeddings, yang dapat dipanggil ke dalam sesi RP tertentu.
- **SessionKey:** Identitas unik ruang percakapan RP (`guildId:channelId` atau `guildId:channelId:threadId`) untuk mengisolasi riwayat chat, *auto-proxy*, dan karakter AI aktif antar-ruangan.

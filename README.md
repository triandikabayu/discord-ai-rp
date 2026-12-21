<div align="center">

# Discord AI RP Bot

**Roleplay chat, character proxy, dan AI persona engine dalam satu bot Discord.**

Ketik dengan proxy tag, pesanmu tampil sebagai karaktermu. Panggil tokoh dari wiki, bot mempelajari gaya bicaranya lalu memerankannya in-character di channel mana pun.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![discord.js](https://img.shields.io/badge/discord.js-v14-5865F2?logo=discord&logoColor=white)](https://discord.js.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20%2B%20pgvector-4169E1?logo=postgresql&logoColor=white)](https://github.com/pgvector/pgvector)
[![Redis](https://img.shields.io/badge/Redis-cache%20%26%20session-DC382D?logo=redis&logoColor=white)](https://redis.io)

</div>

---

## Fitur

**Karakter pemain (proxy)**, seperti Tupperbox atau PluralKit:

- Proxy tag prefix/suffix per karakter (`aya: teks`, `[teks]`, `> teks`)
- Auto-proxy `LATCH` (ikut karakter terakhir) dan `STICKY` (terkunci satu karakter per channel/thread)
- Pesan asli dihapus dan dikirim ulang via webhook dengan nama plus avatar karakter
- OOC bypass: pesan diawali `//` atau dibungkus `(( ))` tidak pernah di-proxy
- Edit, hapus, dan cek pemilik asli pesan proxy lewat klik kanan

**Karakter AI (NPC)** dengan LLM lokal:

- `/npc summon` mengambil lore dari Fandom, Wikipedia, wiki.gg, fextralife, atau web umum, lalu meringkasnya menjadi BehaviorProfile (identitas, gaya bicara, mannerisms, 5-8 contoh dialog, batasan karakter)
- Lore disimpan sebagai embedding di pgvector dan dicari kembali saat percakapan berjalan (RAG top-4)
- Sesi terisolasi per channel dan thread: NPC yang sama bisa tampil di banyak ruang dengan memori berbeda
- Anti-loop: maksimal 2 balasan AI berturut-turut sebelum manusia harus ikut bicara
- Trigger fleksibel: mention nama, reply pesan NPC, atau mode `active` yang bergiliran dalam percakapan
- Antrean inferensi FIFO, indikator mengetik setelah NPC dipilih
- Balasan adaptif, ingatan per pemain dan karakter proxy, suasana hati serta kepercayaan per sesi

## Cara kerja

```mermaid
flowchart LR
    A["messageCreate"] -->|"filter bot, DM, blacklist, OOC"| B{"Proxy tag / auto-proxy?"}
    B -->|"ya"| C["Kirim via webhook karakter"]
    C --> D["Hapus pesan asli"]
    D --> E["Attribution + event"]
    B -->|"tidak"| F["HumanMessageSentEvent"]
    E --> G{"NPC aktif di sesi?"}
    F --> G
    G -->|"mention / reply / active"| H["RAG lore (pgvector)"]
    H --> I["Rakit prompt (token budget)"]
    I --> J["Antrean LLM (FIFO)"]
    J --> K["Balasan in-character via webhook"]
```

## Persyaratan

| Komponen | Versi | Keterangan |
| :--- | :--- | :--- |
| Node.js | 22 LTS atau lebih baru | runtime |
| Docker | dengan Compose V2 | menjalankan PostgreSQL + pgvector & Redis, semua OS |
| LLM runtime | LM Studio atau Ollama | API OpenAI-compatible, 1 model chat + 1 model embedding |
| Token bot Discord | | dari [Discord Developer Portal](https://discord.com/developers/applications) |

Rekomendasi model (total ~7.5 GB VRAM pada RTX 3060 12GB): `Gemma 12B Q4` untuk chat dan `nomic-embed-text-v1.5` (dimensi 768) untuk embedding.

## Setup cepat

Prasyarat diinstal sekali saja:

```bash
# Node.js 22+ (Linux/WSL via nvm)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash && nvm install 22

# Docker (Linux: Debian/Ubuntu)
curl -fsSL https://get.docker.com | sudo sh && sudo usermod -aG docker "$USER"   # logout-login setelah ini

# Windows & macOS: unduh Docker Desktop dari https://www.docker.com/products/docker-desktop/
```

Lalu jalankan:

```bash
git clone https://github.com/triandikabayu/discord-ai-rp.git
cd discord-ai-rp
npm install
cp .env.example .env   # Windows (PowerShell): Copy-Item .env.example .env
# Isi .env sebelum menjalankan bot
npm run dev
```

Isi `DISCORD_TOKEN`, `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD`, dan `REDIS_PASSWORD` di `.env`. Gunakan kata sandi yang berbeda. Sesuaikan `LLM_BASE_URL`, `LLM_MODEL`, dan `EMBED_MODEL` dengan server lokal. Masukkan kunci API hanya jika server memerlukannya. Jangan menyimpan kredensial di `.env.example`.

`npm run services` membaca `.env` dan memasang kata sandi masing-masing layanan melalui Compose secrets. Variabel shell dengan nama yang sama memiliki prioritas lebih tinggi.

Compose membuka port di loopback. PostgreSQL memakai `127.0.0.1:15432` dan Redis memakai `127.0.0.1:16379` secara default. Volume PostgreSQL yang sudah ada tetap memerlukan kredensial lama. Untuk layanan eksternal, isi `DATABASE_URL` dan `REDIS_URL` lalu jalankan `npm run db:migrate` dan `npm start` tanpa Compose. Kedua URL mengesampingkan pengaturan komponen dan tidak mengubah konfigurasi container.

Perintah terkait service Docker:

| Perintah | Fungsi |
| :--- | :--- |
| `npm run dev` | nyalakan service + migrasi + jalankan bot (mode watch) |
| `npm run services` | nyalakan PostgreSQL + Redis saja |
| `docker compose down` | matikan service (data tetap tersimpan di volume) |

Siapkan model di LM Studio: load model chat dan `text-embedding-nomic-embed-text-v1.5` bersamaan, pastikan server menyala (tab Developer). Untuk Ollama: `ollama pull gemma3:12b` dan `ollama pull nomic-embed-text`.

Undang bot ke server dengan URL dari Developer Portal, OAuth2, scope **`bot`** dan **`applications.commands`**, lalu isi `DISCORD_GUILD_ID` di `.env` supaya perintah terdaftar instan saat development.

### Masalah umum

- **`docker compose` tidak dikenali** → Docker belum terpasang atau versi lama; pasang Docker Desktop (Windows/macOS) atau get.docker.com (Linux).
- **Port 5432/6379 sudah dipakai** (misal Postgres/Redis terpasang native) → matikan service lokalnya, atau ganti mapping port di `docker-compose.yml` (misal `"5433:5432"`) lalu sesuaikan `DATABASE_URL` di `.env`.
- **Migrasi gagal: extension "vector" is not available** → kamu memakai image Postgres biasa, bukan `pgvector/pgvector:pg16` dari `docker-compose.yml`.
- **`Missing env var: DISCORD_TOKEN`** → file `.env` belum dibuat atau belum diisi.

## Konfigurasi (`.env`)

| Variabel | Default | Keterangan |
| :--- | :--- | :--- |
| `DISCORD_TOKEN` | wajib | token bot |
| `DISCORD_GUILD_ID` | kosong | registrasi command instan ke 1 server (dev); kosong = global |
| `POSTGRES_HOST`, `POSTGRES_PORT` | `127.0.0.1`, `15432` | Koneksi bot dan migrasi ke PostgreSQL |
| `POSTGRES_USER`, `POSTGRES_DB` | Lihat contoh | Pengguna dan nama database |
| `POSTGRES_PASSWORD` | Wajib untuk Compose | Kata sandi PostgreSQL |
| `REDIS_HOST`, `REDIS_PORT` | `127.0.0.1`, `16379` | Koneksi bot ke Redis |
| `REDIS_PASSWORD` | Wajib untuk Compose | Kata sandi Redis |
| `DATABASE_URL`, `REDIS_URL` | Kosong | URL alternatif untuk layanan eksternal |
| `LLM_TIMEOUT_MS`, `EMBED_TIMEOUT_MS` | 120000, 15000 | Batas waktu tiap permintaan |
| `RAG_MIN_SCORE` | 0.45 | Ambang kemiripan lore, dari -1 hingga 1 |
| `EMBED_API_KEY` | Mengikuti `LLM_API_KEY` | Kunci terpisah untuk embedding jika perlu |
| `LLM_BASE_URL` | `http://localhost:11434/v1` | LM Studio: `http://localhost:1234/v1` |
| `LLM_MODEL` | `gemma-4-12b-q4_k_m` | ID model chat |
| `LLM_API_KEY` | kosong | tidak wajib untuk runtime lokal |
| `EMBED_MODEL` | `nomic-embed-text` | LM Studio: `text-embedding-nomic-embed-text-v1.5` |
| `EMBED_DIMENSIONS` | `768` | harus sama dengan dimensi di skema database |

## Perintah

**Karakter pemain**

| Perintah | Fungsi |
| :--- | :--- |
| `/char create` | buka form pembuatan karakter (nama, avatar, proxy tag, bio) |
| `/char edit <nama>` | ubah tampilan atau proxy tag |
| `/char list` | daftar karakter milikmu |
| `/proxy autoproxy <mode> [karakter]` | set `off`, `latch`, atau `sticky` di channel ini |

**Karakter AI**

| Perintah | Fungsi |
| :--- | :--- |
| `/npc summon <nama> [wiki_url] [avatar_url]` | panggil karakter, belajar dari wiki jika diberikan |
| `/npc train <nama> [jenis]` | moderator dapat menambah lore, memasukkan `situasi \| dialog`, mengganti gaya bicara atau batasan karakter |
| `/npc memory <nama> [karakter]` | lihat 10 ingatan terbaru tentang dirimu atau satu karakter milikmu di sesi ini |
| `/npc forget <nama> <id> [karakter]` | hapus ingatan jangka panjang berdasarkan ID dari daftar, riwayat percakapan pendek tetap ada |
| `/npc regenerate` | moderator dapat mengganti jawaban terakhir NPC yang langsung menanggapi pemain |
| `/npc debug` | moderator dapat melihat model dan jumlah tugas inferensi |
| `/npc profile <nama>` | lihat Behavior Sheet hasil pembelajaran |
| `/npc dismiss [nama]` | keluarkan dari sesi ini, data pembelajaran tetap tersimpan |
| `/npc list` | daftar NPC aktif di sesi |
| `/npc mode <nama> <mode>` | `passive` (mention/reply saja) atau `active` (bergiliran) |

**Lainnya**

| Perintah | Fungsi |
| :--- | :--- |
| `/scene start <latar>` | moderator memulai adegan baru dan membersihkan 20 pesan terakhir dari konteks AI |
| `/scene recap` | ringkasan latar dan percakapan terbaru yang tersimpan saat NPC aktif |
| `/scene end` | moderator mengosongkan latar dan konteks pendek. NPC serta ingatan jangka panjang tetap ada |
| `/scene export [format]` | ekspor log RP jadi `.md` atau `.txt` |
| `/config channel` | kelola whitelist/blacklist channel (moderator) |
| `/config modrole` | set role moderator bot |

**Klik kanan pada pesan webhook:** `Edit RP Message`, `Delete RP Message`, `Who Posted This?`

Contoh alur lengkap:

```
/npc summon nama:C.C. wiki_url:https://codegeass.fandom.com/wiki/C.C.

Aya: C.C., pizza terakhir masih ada nggak?
C.C.: *mengangkat kotak pizza, menggoyangkannya* Kosong. Kamu telat.
```

## Arsitektur

Modular monolith dengan Clean Architecture dan DDD. Dependensi hanya boleh mengarah ke dalam: domain dan application tidak menyentuh `discord.js`, Drizzle, maupun HTTP client.

```mermaid
flowchart TB
    subgraph Presentasi ["4. Presentation (discord.js + zod)"]
        P["commands, modals, context menus, presenters, subscribers"]
    end
    subgraph Infra ["3. Infrastructure (Drizzle, pgvector, Redis, webhook, LLM, scraper)"]
        I["repositories, adapters, schemas, mappers"]
    end
    subgraph Aplikasi ["2. Application (use case + ports)"]
        AP["SendProxiedMessage, SummonAndLearn, GenerateReply"]
    end
    subgraph Domain ["1. Domain (pure TypeScript)"]
        D["ProxyTag, SessionKey, BehaviorProfile, matcher, assembler, anti-loop"]
    end
    P --> I --> AP --> D
```

| Bounded Context | Tanggung jawab | Schema DB |
| :--- | :--- | :--- |
| `character-persona` | profil karakter pemain, proxy tags | `persona` |
| `proxy-messaging` | tag matcher, webhook dispatch, attribution | `proxy` |
| `ai-persona` | fetch and learn, RAG, multi-session reply | `ai_persona` |
| `scene-session` | ekspor transkrip RP | |
| `guild-config` | whitelist/blacklist channel, role moderator | `guild_config` |

Komunikasi antar modul lewat `public-api` facade dan domain events (`ProxiedMessageSentEvent`, `HumanMessageSentEvent`, `AiCharacterRepliedEvent`). Detail lengkap ada di [docs/architecture](docs/architecture).

<details>
<summary>Struktur folder</summary>

```
src/
├── shared-kernel/          Result, value objects, event bus, ports lintas modul
├── bot/                    bootstrap client, composition root, listeners
└── modules/
    ├── character-persona/  domain → application → infrastructure → presentation
    ├── proxy-messaging/
    ├── ai-persona/
    ├── scene-session/
    └── guild-config/
tests/                      unit (matcher, SessionKey, assembler) + use case (mock ports)
drizzle/                    migrasi SQL
```

</details>

## Pengembangan

```bash
npm run dev          # semua layanan + migrasi + bot (watch mode)
npm run test         # vitest: domain unit + use case integration
npm run eval:dialogue # tiga contoh percakapan sintetis ke server LLM tanpa Discord
npm run typecheck    # tsc --noEmit (strict)
npm run db:generate  # regenerate migrasi setelah mengubah schema
```

Aturan yang dijaga: domain dan application bebas dependensi eksternal, `Result<T, E>` untuk error handling, tidak ada foreign key lintas bounded context, semua tabel punya `guild_id`.

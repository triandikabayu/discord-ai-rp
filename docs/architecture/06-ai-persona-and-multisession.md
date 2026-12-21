# 06. AI Character Persona, Behavior Learning & Multi-Session Architecture

Dokumen ini mengatur arsitektur teknis untuk modul `ai-persona` agar bot mampu mempelajari karakteristik tokoh fiksi secara dinamis dan menjalankan banyak sesi RP secara paralel pada perangkat keras lokal (**RTX 3060 12GB** dengan **Gemma 4 12B `Q4_K_M`**).

## 1. Pipeline "Fetch & Learn" Karakter (`SummonAndLearnCharacterUseCase`)
Bot tidak melakukan *fine-tuning* bobot model, melainkan menggunakan **Knowledge & Style Distillation** saat karakter pertama kali dipanggil (`/npc summon <nama> [wiki_url]`):

```mermaid
sequenceDiagram
    actor Player
    participant Cmd as /npc summon Command
    participant UC as SummonAndLearnUseCase
    participant Fetcher as ILoreFetcherPort (Wiki/Web)
    participant LLM as Gemma 4 12B (Distillation)
    participant Embed as Local Embedding Model
    participant DB as PostgreSQL + pgvector

    Player->>Cmd: /npc summon "Kael" https://wiki.../Kael
    Cmd->>Cmd: interaction.deferReply()
    Cmd->>UC: execute(guildId, sessionKey, name, url)
    UC->>Fetcher: fetchCharacterLore(name, url)
    Fetcher-->>UC: rawBiographyText + rawQuotes
    UC->>LLM: extractBehaviorProfile(rawBiographyText)
    LLM-->>UC: JSON BehaviorProfile (Style, Mannerisms, Few-Shot)
    UC->>Embed: embedChunks(chunkText(rawBiographyText))
    Embed-->>UC: float[][] vectors
    UC->>DB: Save AiCharacterPersona + LoreEmbeddings + Bind SessionKey
    UC-->>Cmd: AiCharacterDTO + Greeting Message
    Cmd-->>Player: Embed Behavior Sheet + Webhook Greeting
```

### Struktur JSON `BehaviorProfile` Hasil Ekstraksi LLM
Prompt ekstraksi wajib meminta Gemma 4 12B mengeluarkan JSON tervalidasi Zod dengan struktur berikut:
- `coreIdentity`: Ringkasan latar belakang, motivasi utama, dan sifat dasar (maks. 150 kata).
- `worldviewAndRelationships`: Cara karakter memandang dunia, sekutu, musuh, dan orang asing.
- `speechStyle`: Pola kalimat, tingkat formalitas, dialek/kosakata khas, dan penggunaan tanda baca.
- `actionMannerisms`: Gaya penulisan narasi tindakan di antara tanda bintang (contoh: `*menyandarkan punggung ke dinding batu sambil memutar koin perak*`).
- `fewShotExamples`: Array berisi 5–8 pasangan `{ context, dialogue }` sebagai jangkar gaya bicara nyata (*in-context learning*).
- `inCharacterBoundaries`: Batasan peran agar karakter tidak bertindak di luar watak aslinya atau berbicara seperti asisten AI.

## 2. Arsitektur Multi-Session & Isolasi Konteks (`SessionKey`)
Banyak channel dan Discord Thread dapat menjalankan sesi RP dengan karakter AI berbeda secara bersamaan tanpa saling mencampur memori:

1. **Kunci Isolasi (`SessionKey`):**
   - Channel biasa: `<guildId>:<channelId>`
   - Discord Thread: `<guildId>:<parentChannelId>:<threadId>`
2. **Komposisi Memori per Sesi:**
   - **Session Binding (PostgreSQL):** Menyimpan daftar `aiCharacterId` yang sedang aktif di `SessionKey` tertentu (maksimal 3 karakter AI aktif per sesi agar konteks tetap fokus).
   - **Short-Term Sliding Window (Redis):** Key `session:history:<sessionKey>` menyimpan maksimal **20 pesan terakhir** (`{ speakerName, isAi, content, timestamp }`). Setiap kali ada pesan pemain maupun balasan AI di sesi tersebut, item baru di-push (`RPUSH`) dan dipangkas (`LTRIM -20 -1`).
   - **Long-Term Episodic & Lore RAG (`pgvector`):** Saat pesan baru masuk, teks pesan diubah menjadi vektor embedding dan dicari **Top-4 `LoreChunk`** dengan *cosine similarity* tertinggi yang difilter khusus berdasarkan `WHERE ai_character_id = :targetId`.
3. **Anti-Loop Guardrail (Interaksi Antar-AI):**
   - Jika terdapat 2 karakter AI di dalam satu `SessionKey`, karakter AI diperbolehkan saling merespons maksimal **2 giliran berturut-turut**. Setelah itu, sistem menahan balasan otomatis hingga ada pemain manusia yang mengirim pesan baru.

## 3. Token Budget & Optimasi GPU Lokal (RTX 3060 12GB)
Untuk menjaga latensi tetap cepat (~35–40 tok/s) dan mencegah *VRAM spillover* pada **RTX 3060 12GB**:

### Memori percakapan dan alur balasan

- `ai_persona.lore_embeddings` menyimpan materi karakter bersama per server. Baris lama dengan sumber `episodic-memori` tidak memiliki identitas sesi dan dikecualikan dari pencarian serta penghitungan lore.
- `ai_persona.memories` dan `ai_persona.relationships` dibatasi oleh server, sesi, NPC, dan ID karakter proxy atau akun pemain. Nama dan identitas dapat diperbarui. Ungkapan penting lain dicocokkan dengan aturan kata kunci. Saat embedding gagal, konteks pendek dan ingatan terbaru tetap tersedia.
- `SessionTasks` mengurutkan pekerjaan per sesi dalam satu proses. Balasan antar-NPC berjalan dalam tugas asal, harus menyebut NPC lain, dan tunduk pada batas dua giliran AI. Antrean inferensi tunggal digunakan untuk ekstraksi profil, sambutan, percakapan dan ringkasan.
- `/scene start` dan `/scene end` mengatur latar di Redis dan mereset riwayat pendek tanpa menghapus hubungan atau ingatan jangka panjang. `/npc forget` menghapus satu ingatan jangka panjang milik pemanggil.
- `/npc train` menyediakan pilihan jenis latihan. Perubahan profil berlaku untuk NPC di seluruh server. Mode aktif dipilih bergiliran setelah penentuan target dari reply dan nama lengkap.

### Alokasi Context Window (Total 16,384 Token)
`PersonaPromptAssemblerService` wajib membatasi ukuran komponen prompt sebelum dikirim ke LLM:
- **System Instructions & `BehaviorProfile`:** ~1,200 token
- **Few-Shot Dialogue Anchors:** ~800 token
- **Retrieved Lore Chunks (Top-4 RAG):** ~1,500 token
- **Sliding Window Chat History (20 pesan terakhir):** ~4,000 token
- **Max Completion Output Tokens:** `600` token (cukup untuk 1–3 paragraf narasi & dialog RP yang padat).

### Inference Queue & Runtime Tuning
- **Concurrency Control (`IInferenceQueuePort`):** Gunakan antrean FIFO dengan `concurrency: 1` (atau `2` jika `NUM_PARALLEL=2` dengan konteks 8K/slot). Saat pesan mengantre, adapter Discord memanggil `channel.sendTyping()` setiap 7 detik hingga balasan terkirim via Webhook.
- **Konfigurasi Server LLM Lokal:**
  - Model Utama: **Gemma 4 12B `Q4_K_M`** (~7.1 GB VRAM)
  - Model Embedding: **`nomic-embed-text`** atau **`bge-small`** (~0.4 GB VRAM)
  - Flag Runtime: **Flash Attention = ON**, **KV Cache Quantization = `Q8_0`**, dan **Prompt Caching = ON** (menyimpan cache komputasi *system prompt* karakter di RAM 16GB saat bot berganti antar-sesi).

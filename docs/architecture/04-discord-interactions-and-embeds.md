# 04. Discord Interactions, Webhooks, NPC Commands & Embeds

## 1. Alur Pipeline Pesan Chat (`messageCreate` -> Proxy -> AI Trigger)
Setiap pesan masuk ke gateway wajib melewati urutan pipeline berikut:

1. **Pre-Filter:** Abaikan pesan dari bot lain (`author.bot && !webhookId`), DM, atau channel yang masuk daftar *blacklist* server.
2. **OOC Detection:** Jika isi pesan cocok dengan pola OOC (`(( ... ))` atau diawali `//`), lewati proses proxy maupun pemicu balasan karakter AI.
3. **Player Proxy Resolution (`SendProxiedMessageUseCase`):**
   - Jika pesan berasal dari pengguna manusia (`!webhookId`), cek kecocokan `ProxyTag` atau status `AutoProxyMode` (`LATCH`/`STICKY`) pada `SessionKey` aktif.
   - Jika cocok: kirim ulang pesan via Webhook atas nama karakter pemain, hapus pesan asli pemain, simpan *attribution*, dan publikasikan `ProxiedMessageSentEvent`.
4. **AI Character Reply Trigger (`GenerateCharacterReplyUseCase`):**
   - Mendengarkan pesan manusia biasa (yang tidak di-proxy) maupun `ProxiedMessageSentEvent` (pesan karakter pemain) pada `SessionKey` yang memiliki karakter AI aktif.
   - **Syarat Pemicu:** Pesan me-*mention* nama karakter AI, me-*reply* pesan webhook milik karakter AI tersebut, atau mode sesi diset ke *Active Scene Participant*.
   - **Anti-Loop Guard:** Jika pengirim pesan sebelumnya adalah karakter AI lain, periksa jumlah balasan AI berturut-turut di `SessionKey` tersebut (maksimal `2` giliran berturut-turut tanpa interaksi pemain manusia) untuk mencegah *infinite loop*.
   - **Typing Indicator:** Panggil `channel.sendTyping()` saat tugas masuk ke `IInferenceQueuePort` agar pemain melihat indikator bot sedang mengetik.

## 2. Standar Slash Commands & Context Menus

### Slash Commands: Player Character & Proxy (`/char`, `/proxy`, `/scene`)
- `/char create` — Membuka **Modal** pembuatan karakter pemain (Nama, Avatar URL, Proxy Tag, Bio).
- `/char edit` — Mengubah tampilan, bio, atau *proxy tag* karakter.
- `/char list` — Menampilkan daftar karakter milik pemain beserta *proxy tag*-nya.
- `/proxy autoproxy <mode> [character]` — Mengatur mode `OFF`, `LATCH`, atau `STICKY` pada `SessionKey` aktif.
- `/scene export` — Mengekspor log percakapan RP di channel/thread aktif menjadi file `.md` atau `.txt`.

### Slash Commands: AI Character Persona (`/npc`)
- `/npc summon <name> [wiki_url] [avatar_url]` — Memanggil karakter spesifik ke sesi saat ini (`SessionKey`). Jika karakter belum ada di database, bot akan menjalankan *Fetch & Learn* dari `wiki_url` (atau pengetahuan dasar LLM), mengekstrak `BehaviorProfile`, dan langsung menyapanya secara *in-character*.
- `/npc train <name>` — Membuka **Modal** atau menerima lampiran teks berisi contoh dialog/lore tambahan untuk memperkaya gaya bicara karakter yang sudah ada.
- `/npc profile <name>` — Menampilkan kartu `BehaviorProfile` hasil pembelajaran AI (Gaya bicara, sifat utama, *catchphrase*, dan jumlah *lore chunks* tersimpan).
- `/npc dismiss [name]` — Menonaktifkan karakter AI dari `SessionKey` saat ini tanpa menghapus data pembelajarannya dari database.

### Message Context Menus (Klik Kanan Pesan Webhook)
1. **`Edit RP Message`:** Memverifikasi `interaction.user.id === originalAuthorId`, membuka **Modal** edit teks, dan memperbarui pesan webhook.
2. **`Delete RP Message`:** Memverifikasi kepemilikan (atau izin Moderator), lalu menghapus pesan webhook.
3. **`Who Posted This?`:** Menampilkan info *ephemeral* pemilik asli pesan proxy (atau menandai bahwa pesan tersebut dihasilkan oleh **AI Persona** beserta nama modelnya).

## 3. Protokol Component Custom ID
Semua `customId` komponen interaktif Discord **WAJIB** mengikuti format:

```text
<bounded-context>:<action>:<entityId>[:<extraParam>]
```

Contoh konkret:
- Submit modal edit pesan webhook: `proxy:edit_msg_submit:<webhookMessageId>`
- Konfirmasi penghapusan karakter pemain: `persona:delete_confirm:<characterId>`
- Konfirmasi penyimpanan hasil *Behavior Distillation* AI: `ai_persona:confirm_profile:<aiCharacterId>`

### Aturan Keamanan & UX Interaksi
- **Defer Wajib pada Proses AI:** Command `/npc summon` dan `/npc train` wajib memanggil `await interaction.deferReply()` di baris pertama karena proses *scraping* dan ekstraksi LLM membutuhkan waktu beberapa detik.
- **Ephemeral First:** Semua balasan dari *Context Menu* (`Who Posted This?`), konfigurasi `/proxy`, dan error validasi menggunakan `ephemeral: true` agar tidak merusak suasana RP.

## 4. Standar Desain Embed & Presenter (`presenters/`)
| Konteks Embed | Kode Warna Hex | Penggunaan |
| :--- | :--- | :--- |
| **Player Character Profile** | `#8B5CF6` (Violet) | Kartu profil karakter pemain (`/char info`, `/char list`). |
| **AI Persona / Behavior Sheet** | `#EC4899` (Magenta / Arcane) | Kartu hasil pembelajaran karakter AI (`/npc profile`, `/npc summon`). |
| **Scene / Narration System** | `#3B82F6` (Royal Blue) | Status *auto-proxy*, pengikatan sesi, ekspor transkrip. |
| **Success / Confirmation** | `#10B981` (Emerald Green) | Karakter tersimpan, *lore* berhasil dipelajari, pesan RP diedit. |
| **Domain / Validation Error** | `#6B7280` (Slate Gray) | Tag bentrok, URL wiki gagal diakses, atau bukan pemilik pesan. |

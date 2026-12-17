# Lubukduit — Lead Unifi

Aplikasi peribadi untuk mengoptimumkan bajet pemasaran Unifi dan memantau lead daripada saluran yang disambungkan. Tiada borang lead manual dalam aplikasi. Dashboard hanya untuk akaun pemilik.

## Pelan AI optimize bajet RM1,000

### Sasaran dan takrif

- Had semua kos pemasaran: **RM1,000 bagi setiap bulan kalendar**.
- Auto-rule menggunakan **CPA per lead berkualiti** dengan sasaran **RM20**. Jika semua bajet digunakan pada sasaran ini, hasil matematiknya kira-kira 50 lead berkualiti.
- CPA per sale dipaparkan berasingan sebagai metrik perniagaan; ia tidak memacu rule RM20.
- Kos termasuk belanja platform dan kos saluran yang direkodkan (contohnya kerja/kandungan SEO). Komitmen tetap yang tidak boleh dihentikan melalui API tidak akan dibatalkan automatik.

### Cara AI membahagi bajet

1. Tiada pecahan peratus tetap bagi Meta, TikTok, Google, SEO atau WhatsApp. AI bermula dengan data prestasi yang tersedia dan tidak mereka-reka keputusan atau pecahan.
2. Saluran tanpa sejarah mendapat **ujian kecil dengan had maksimum RM46** (2.3 × CPA sasaran). Ujian boleh dijalankan bergilir supaya jumlah bajet ujian dan perbelanjaan sedia ada tidak melampaui RM1,000.
3. CPA dikira sebagai `kos saluran ÷ lead berkualiti yang diatributkan`. Lead pendua, tak sah, tiada persetujuan atau di luar kawasan sasaran tidak dikira sebagai lead berkualiti.
4. **CPA < RM20: SCALE** — tambah had bajet daripada baki yang ada, dengan bahagian lebih besar kepada saluran yang menghasilkan lead berkualiti lebih murah.
5. **CPA = RM20: TEST/HOLD** — kekalkan ujian dan kumpul data; jangan tambah atau hentikan hanya kerana pembundaran.
6. **CPA > RM20: KILL** — hentikan kempen/saluran berbayar yang boleh dikawal melalui API dan pulangkan bajet belum digunakan ke baki untuk diagihkan semula. Jika belum ada lead berkualiti, kekal TEST sehingga had ujian RM46; selepas itu KILL.
7. Jika tiada saluran yang memenuhi sasaran, AI tidak dipaksa menghabiskan baki. Baki kekal tidak digunakan sehingga ada saluran layak atau pemilik mengubah keputusan.
8. Bajet bulanan ialah hard cap: perancangan mengambil kira spend direkod dan spend belum disahkan yang diketahui. Platform juga perlu mempunyai had belanja; jika data spend stale atau API gagal, AI berhenti menaikkan bajet dan menandakan status untuk pemilik.

### Saluran dan geo-targeting

- **Meta Ads** ialah satu saluran termasuk placement Facebook/Instagram; Facebook tidak diberi bajet kedua yang bertindih.
- **TikTok Ads, Google Ads, SEO dan WhatsApp** direkod berasingan. WhatsApp bermaksud inbound atau iklan click-to-WhatsApp dengan opt-in, bukan mesej sejuk.
- **Geo-targeting ialah dimensi kempen, bukan saluran bajet tambahan.** Prestasi dibanding mengikut negeri dan saluran untuk Sabah, Sarawak, Terengganu, Selangor, Kelantan, Johor, Melaka dan Negeri Sembilan.
- AI menyusun keutamaan negeri berdasarkan bilangan dan kos lead berkualiti serta keputusan coverage yang sah. Ia tidak menganggap negeri paling ramai penduduk semestinya paling mudah close.
- SEO mempunyai tempoh atribusi lebih panjang dan mungkin melibatkan kos tetap; AI boleh mengukur serta mencadangkan perubahan, tetapi tidak membatalkan kontrak/komitmen luar secara automatik.

### Lead acquisition, kualiti dan dashboard

- Leads masuk daripada lead form rasmi Meta/Google/TikTok, webhook/API yang dibenarkan, tracking UTM, SEO dan WhatsApp yang dimulakan pelanggan. AI tidak scrape komen untuk mengutip nombor telefon/alamat dan tidak menghantar mesej tanpa izin.
- Kualiti ditentukan daripada persetujuan, nombor yang sah, pendua, minat/kelayakan, negeri dan semakan coverage melalui sumber yang dibenarkan. Coverage tidak boleh diteka daripada alamat.
- Lead berkualiti dan lead ditolak dipisahkan dengan sebab keputusan; lead tidak dipadam senyap-senyap. Paparan utama mengutamakan lead berkualiti.
- Widget memaparkan sumber/negeri, leads diterima dan berkualiti, kos, CPA per lead berkualiti, CPA per sale jika tersedia, bajet digunakan serta baki bulanan.

### Had pelaksanaan

AI boleh mengira cadangan dan keputusan daripada data yang disambungkan, tetapi tidak boleh mengakses saluran sebenar tanpa OAuth/API rasmi. Struktur kod dalam versi ini menyediakan model dan enjin keputusan; pelaksanaan sebenar Scale/Kill memerlukan connector platform, pengesahan lead, penyimpanan kelayakan dengan selamat dan ujian spend cap. Tiada kempen atau belanja sebenar akan diubah tanpa connector yang dikonfigurasi.

### Persediaan akaun sebelum integrasi

Tiada akaun Facebook Page, Instagram, Meta Ads atau TikTok Ads tersedia lagi. Oleh itu semua connector kekal tidak aktif dan tiada data prestasi sebenar boleh dibaca. Sebelum integrasi:

1. Sediakan Facebook Page dan Instagram Professional, kemudian tetapkan Business Portfolio/Ads account Meta serta kaedah pembayaran.
2. Sediakan TikTok Business/Ads hanya apabila bersedia menguji saluran itu; Google Ads boleh ditambah sebagai saluran carian berintensi tinggi.
3. Gunakan lead form rasmi atau iklan click-to-WhatsApp dengan persetujuan yang jelas. WhatsApp bukan saluran untuk mesej sejuk.
4. Sambungkan akaun melalui OAuth/API rasmi apabila tersedia. Jangan letak kata laluan atau access token dalam chat, kod browser atau repositori.

## Konfigurasi Supabase

1. Cipta projek Supabase dan jalankan migrasi SQL dalam `supabase/migrations/` mengikut susunan nama fail.
2. Dalam Supabase Auth, jemput alamat e-mel pemilik dan matikan pendaftaran pengguna awam. Log masuk aplikasi menggunakan pautan e-mel.
3. Daftarkan akaun pemilik dalam jadual kawalan akses:

   ```sql
   insert into public.app_owner (user_id)
   select id from auth.users
   where lower(email) = lower('pemilik@contoh.com')
   on conflict do nothing;
   ```

4. Salin `.env.example` sebagai `.env.local`, kemudian isi Project URL dan anon/publishable key. Kunci service-role, jika diperlukan oleh webhook server, mesti kekal server-side dan tidak boleh bermula dengan `NEXT_PUBLIC_`.
5. Jalankan `npm install`, kemudian `npm run dev`.

Jangan masukkan sebarang service-role key ke kod browser atau repositori. Polisi Row Level Security menghadkan data dashboard kepada pemilik.

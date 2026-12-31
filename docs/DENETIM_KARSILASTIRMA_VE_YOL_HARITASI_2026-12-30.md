# DCABOT — Çift Denetim Karşılaştırması ve Birleşik Yol Haritası

**Tarih:** 30 Aralık 2026
**Dal:** `codex/apply-audit-2026-11-22` (HEAD `31efe27`; çalışma ağacında 28 Kas–30 Aralık arası commit'lenmemiş değişiklikler)
**Denetçiler:** ZCode (bu oturum; okuma + koşurma + düzeltme) ve Antigravity CLI `agy 1.6.6` / `gemini-helium-xhigh` (`--mode plan`, salt-okunur; ham rapor: [DENETIM_ANTIGRAVITY_2026-12-30.md](DENETIM_ANTIGRAVITY_2026-12-30.md))

---

## 1. Yönetici özeti

İki denetçi birbirini tamamladı. **ZCode** ortam, altyapı, CI, auth/proxy, SSE istemcisi, panik yüzeyi ve bağımlılıklara odaklandı ve **doğrulanabilir her bulguyu düzeltip yeniden koştu**; **Antigravity** motorun içine (hedge yaşam döngüsü, muhasebe, borsa adaptörleri, Pine, strateji) indi ve 24 Aralık raporunun kaçırdığı **3 P0 + 25 P1** bulgu üretti. Antigravity'nin P0/P1 iddialarının 17'si bu oturumda kaynak koddan **bağımsız olarak doğrulandı**; hiçbiri yanlış pozitif çıkmadı.

**Sonuç itibarıyla:** ortam/altyapı/CI hataları kapandı, 14 motor hatası düzeltildi, tüm kapılar yeşil (Rust 409/409, UI 46/46, e2e 52/52, lint/tsc temiz, cargo audit 0, npm audit 0, Docker derlemesi geçiyor). **LIVE (gerçek para) yolu yine açılmamalı:** hedge muhasebesi (F-03), borsa adaptörleri (F-05..F-08, F-10) ve restart semantiği (F-15) hâlâ açık ve bunlar yalnızca Demo/Testnet'te kanıtlanabilir.

> Not (makine göçü): proje klasörü başka bir Windows kurulumundan kopyalanmış. Host'ta Rust toolchain yok, `.local-runtime/` ACL'si eski SID'e kilitli, git `safe.directory` istiyor. Yerel çalışma yolu bu makinede **Docker**'dır (bkz. §6).

---

## 2. Yöntem ve kapsam farkı

| | ZCode | Antigravity |
|---|---|---|
| Kip | Okuma + koşurma + düzeltme | Salt okunur plan modu (8,5 dk) |
| Koşulan | Docker derleme (Rust 1.99.1 + Next), Rust test/clippy/cargo-audit (pinned builder imajında), tsc, eslint (+ kapatılmış kurallar ölçümü), unit, Playwright e2e (Chrome), depcheck, npm audit, CI aksiyon sürüm doğrulaması, tarayıcı duman testi | Statik okuma (PowerShell `Select-String` taramaları), OKX/Bybit v5 belge doğrulaması (web); test/build koşulmadı |
| Derinlik | Altyapı, güvenlik katmanı, TS veri akışı, bağımlılık, panik yüzeyi, SQL enjeksiyon yüzeyi | Strateji/muhasebe/borsa/Pine mantığı, önceki rapor iddialarının kodla sınanması |
| Dosya değişikliği | Evet (bkz. §4; hiçbir şey commit'lenmedi) | Yok (sha1 + `git status` birebir aynı) |

---

## 3. Bulguların karşılaştırması ve durumu

Durum: ✅ düzeltildi (bu oturum) · 🟡 doğrulandı, açık (yol haritasında) · ⚪ bağımsız doğrulanmadı (Antigravity bulgusu; kod okumasıyla çürütülmedi) · ℹ️ ortam/bilgi

### 3.1 Yalnız ZCode

| Bulgu | Şiddet | Durum |
|---|---|---|
| `Dockerfile` `${RUST_VERSION}` tanımsız → üretim derlemesi kırık (önceki turda düzeltildi) | P1 | ✅ |
| Playwright webServer hostname'siz → Next 16 cross-origin HMR engeli, 42 test fail (önceki tur) | P1 | ✅ |
| ESLint kilitli `.local-runtime` yüzünden EPERM (önceki tur) | P2 | ✅ |
| **`npm run dev` 0.0.0.0'a bağlanıyor, dev modunda auth kapalı → LAN'a açık kimliksiz terminal + motor proxy** | P1 | ✅ `--hostname 127.0.0.1` |
| `docker compose up` `.env`'deki yer tutucu `DCA_API_KEY`/`DCA_VAULT_KEY`'i enjekte edip üretilen sırların üzerine yazıyor | P1 | ✅ `.env`'de yorum + compose uyarısı |
| compose `version: "3.8"` obsolete uyarısı; `useradd -r` uid uyarısı | P3 | ✅ |
| `.env.example` `.env*` ile gitignore'da — taze clone'da şablon yok | P2 | ✅ `!.env.example` |
| `.dockerignore`: 44 MB SQLite yedeği + 38 MB `.audit-runtime` builder katmanına giriyor | P2 | ✅ |
| 13 kullanılmayan paket (`@dnd-kit/*`, `@tanstack/*`, `zod`, `next-intl`, `react-markdown`, `z-ai-web-dev-sdk`, `sharp`, `uuid`, `date-fns`, `@hookform/resolvers`, `bun-types`) + `bun.lock` + şablon paket adı | P3 | ✅ (not: `bun-types` yanında `@types/node` tiplerini de getiriyordu → açıkça eklendi) |
| npm audit: `minimatch` GHSA-p9q2-3w37-w9wr (orta) | P2 | ✅ `npm audit fix` → 0 |
| Health `lastTickAgeS` 0 bot'ta ≈1.79e9 | P3 | ✅ `null` |
| CI aksiyon sürümleri (`checkout@v7`, `setup-node@v7`) | — | ℹ️ geçerli (v7.0.1 / v7.2.0 mevcut) |
| Host `dca_server.exe` son Rust düzenlemelerinden eski; Rust toolchain/MSVC yok; `.local-runtime` ACL kilitli | P2 (ortam) | 🟡 kullanıcı aksiyonu (§6) |
| 28 Kas–24 Aralık işi yalnız bu diskte (58 M + 19 ??) | P1 (süreç) | 🟡 commit/push |

### 3.2 Yalnız Antigravity (motor içi) — ZCode doğrulama durumuna göre

| ID | Bulgu | AGY şiddet | ZCode doğrulaması | Durum |
|---|---|---|---|---|
| F-01 | Hedge bacağı likidasyonu `LIQ-{ts}` öneksiz → `on_fill_leg` bilinmeyeni ANA bacağa yönlendirir | P0 | ✅ Kodda doğrulandı (`engine.rs:856`, `hedge.rs:339-357`) | ✅ fill kimliğine `-hedge-` öneki |
| F-02 | `dca.rs`/`grid.rs` `apply_fill` sonucu `let _` ile atılır; yinelenen fill'te sayaç/ücret/emir sürer | P0 | ✅ Doğrulandı; tetiklenmesi üst katman dedupe hatasına bağlı → ZCode **P1** | ✅ `Ok(false)`→yan etkisiz dönüş, `Err`→fail-closed |
| F-03 | Hedge `deal_seq=1` sabit + `insert_closed_deal_once` ana `bot_id` ile → hedge deal'ları sessizce düşer, `orderLinkId` yinelenir | P0 | ✅ Doğrulandı (`hedge.rs:291`, `deals.rs` `WHERE NOT EXISTS`) | 🟡 açık — bacak kimliği/şema gerekir (Faz 1) |
| F-04 | Selfcheck #22 OKX `can_withdraw`/`read_only` kontrolsüz "PASS" | P1 | ✅ Doğrulandı | ✅ Bybit ile aynı kapı |
| F-05 | Bybit spot alış ücreti `feeCurrency` okunmadan `execPrice` ile çarpılıyor | P1 | ✅ Kod okundu; enstrüman base/quote bağlamı bu fonksiyonda yok | 🟡 Faz 2 |
| F-06 | OKX `accFillFee` (gerçek alan `fee`/`feeCcy`), `executions()` boş | P1 | ⚪ (OKX v5 semantiği; demo test gerekir) | 🟡 Faz 2 |
| F-07 | OKX `set-leverage` isolated'da `posSide` yok | P1 | ⚪ | 🟡 Faz 2 |
| F-08 | OKX hata sınıflaması `err.contains("code=")` string araması | P1 | ✅ Kod okundu | 🟡 Faz 2 |
| F-09 | Mainnet IP kısıtı `"*"`/`0.0.0.0/0` jokerını geçirir | P1 | ✅ Doğrulandı | ✅ jokerlar reddedilir |
| F-10 | Bybit `wallet()` hesap-geneli USD ile coin bakiyesini karıştırıyor | P1 | ⚪ | 🟡 Faz 2 |
| F-11 | `dca_kernel` `realized_fees` giriş ücretini düşmüyor | P1 | ✅ Kod okundu (`if !is_add`) | 🟡 Faz 3 (409 testin muhasebe varsayımını değiştirir) |
| F-12 | `dca_pine::ema_of` tohum son `len` değer (look-ahead) + çift yumuşatma | P1 | ✅ Doğrulandı | 🟡 Faz 3 (kalıcı `TaState` refactor'ı) |
| F-13 | `ta.stoch` high/low argümanlarını yok sayar | P1 | ✅ Doğrulandı | ✅ argümanlar okunur |
| F-14 | `leverage <= 1` → 1x SHORT likidasyonu hiç denetlenmiyor (motor + backtest) | P1 | ✅ Doğrulandı | ✅ yalnız spot / 1x long atlanır |
| F-15 | LIVE `ADD_FUNDS` `-MANUAL-` restart'ta `Reduce`; `STOP` açık emir iptal etmez; `-closeall-` tanınmıyor | P1 | ⚪ | 🟡 Faz 2 |
| F-16 | Kill-switch `{bot}-main-SAFETY-` önekini kaçırır | P1 | ✅ Doğrulandı | ✅ |
| F-17 | `note_safety_order_unplaced` yanlış seviyeyi geri sarar | P1 | ⚪ | 🟡 Faz 3 |
| F-18 | SL `<= 1` kabul edilir, `compute_sl_for` Long'da `>= 1`'i reddeder → SL'siz deal | P1 | ✅ Doğrulandı (create_bot + çalışma zamanı) | ✅ Long için `< 1` |
| F-19 | `InfinityGrid` emir seli; `apply_trail_shift` pozitiflik yok | P1 | ⚪ | 🟡 Faz 3 |
| F-20 | Hedge `safety_order_size` ölçeklenmiyor; `cooldown_bars=0` kilit | P1 | ⚪ | 🟡 Faz 3 |
| F-21 | Global `fills` budaması + `fill_exists` fail-open + yutulan `persist_fill` | P1 | ⚪ | 🟡 Faz 1 |
| F-22 | `deals.rs` `net_pnl` f64 yeniden hesap; `events LIKE` LIMIT'siz; hata yutma | P1 | ⚪ | 🟡 Faz 3 |
| F-23 | `calc_grid` `levels` sınırsız (BigInt::pow DoS); fee-breaker asimetrik değil | P1 | ✅ Doğrulandı | ✅ `[2,500]` + `(&maker,&taker)` |
| F-24 | Makro takvim 9–10 Aralık 2026'da bitiyor → Gate 7, 2027'de sessizce kapalı | P1 | ✅ Doğrulandı; Fed/BLS resmi sayfalarından 2027 tarihleri alındı | ✅ 24 FOMC + 36 CPI, stale testi eklendi |
| F-25 | `list_keys` DB kilidi altında Argon2id + `.unwrap()` | P1 | ✅ Kod okundu (`main.rs:7105-7133`) | 🟡 Faz 4 |
| F-26 | `ai.rs` `ctx_s.truncate(9000)` UTF-8 sınırında panik | P1 | ✅ Doğrulandı (Rust `String::truncate` sözleşmesi) | ✅ char-güvenli kesim |
| F-27 | `hedge-tab.tsx` `"n/d"` kesirleri `Number()` → NaN → `$0.00` | P1 | ✅ Doğrulandı (`Fraction` serde = `to_string()` = "n/d") | ✅ `fracToNum` |
| F-28 | `HEDGE` notional hep short sayılır; `engineUptimeS: 0` | P1 | ✅ Doğrulandı | ✅ uptime · 🟡 exposure (bacak bazlı veri gerekir) |
| F-29..F-35 | Büyük kesir gösterimi, create_bot/delete_bot tutarsızlığı, backtest parity, sinyal O(N²), ölü telemetri, Telegram Markdown, SSE replay sırası | P2 | ⚪ | 🟡 Faz 3-4 |
| F-36 | compose/.env/.dockerignore hijyeni | P2 | ✅ (ZCode §3.1 ile aynı) | ✅ kısmen · 🟡 `DCA_TRUSTED_CLIENT_IP_HEADER` varsayılanı |
| F-37 | `Vault::new` kısa anahtarı kabul eder; `-wal`/`-shm` izinleri | P2 | ⚪ | 🟡 Faz 4 |
| F-38 | `usePoll` AbortController yok; `/api/stream` `Last-Event-ID` iletilmiyor | P2 | ✅ `Last-Event-ID` doğrulandı | ✅ header · 🟡 AbortController |
| F-39 | `studio.tsx` eksik bağımlılık + `bot.venue`; `config-tab` `deviation_pct`; `tv-chart` marker sırası; `settings` ham `fetch` | P2 | ✅ exhaustive-deps 7 uyarı ölçüldü (ZCode bağımsız) | 🟡 Faz 4 |
| F-40 | `risk-warnings` `=== "0"`; forensics 50 iz; bilimsel gösterim | P2 | ⚪ | 🟡 Faz 4 |
| F-41 | ESLint kuralları kapalı; `reactStrictMode:false`; HSTS HTTP'de; clippy advisory | P2 | ✅ (7 exhaustive-deps + 29 unused ölçüldü) | ✅ iki kural `warn` · 🟡 kalan |
| F-42 | Rasyonel payda büyümesi (500+ kısmi dolum) | P2 ŞÜPHE | ⚪ | 🟡 stres testi (Faz 3) |
| F-43 | Kullanılmayan bağımlılık/şablon kalıntısı | P3 | ✅ | ✅ |
| F-44 | README esnek iddialar (296 test, `XTransformPort`, `target_profit_pct:"1"`, "anahtarsız /api/stream") | P3 | ✅ kısmen (296→409, float iddiası) | 🟡 kalan README |

**Şiddet görüş ayrılığı:** F-02 için Antigravity P0 der; ZCode tetikleyicinin üst katman dedupe hatası olduğundan **P1** sayar (sonuç yine ciddi). F-03 P0 olarak korunur (LIVE hedge defterinde sessiz veri kaybı + yinelenen `orderLinkId`).

**Antigravity'nin doğruladığı olumlu bulgular (ZCode ile uyumlu):** mainnet kapısı fail-closed, `/api/stream` Bearer'lı + 128 akış sınırı, `news_safe_url`, `dangerouslySetInnerHTML` yalnız shadcn chart CSS'i, `resolve_okx_pos_side` doğru, `certify.rs` `mc_runs` kırpılıyor. ZCode ek olarak: Bearer/webhook karşılaştırmaları SHA-256 + XOR-fold ile sabit zamanlı; dinamamik SQL yok (enjeksiyon yüzeyi 0); SSE istemcisi sınırlı backoff; clippy 144 uyarı / **0 correctness**.

---

## 4. Bu oturumda düzeltilenler (commit'lenmedi)

**Rust (motor) — 14 nokta:** `ai.rs` (F-26) · `main.rs`: selfcheck OKX (F-04), `lastTickAgeS` null, `summarize_from_cache` uptime (F-28), create_bot SL sınırı (F-18) · `dca_exchange/lib.rs` joker IP (F-09) · `routes_calc.rs` levels + fee-breaker (F-23) · `engine.rs`: hedge LIQ öneki (F-01), kill-switch `-main-SAFETY-` (F-16), 1x short likidasyon (F-14) · `backtest.rs` 1x short (F-14) · `dca.rs` SL sınırı + `apply_fill` (F-02, F-18) · `grid.rs` `apply_fill` (F-02) · `dca_pine/eval.rs` `ta.stoch` (F-13) · `dca_math/macro_calendar.rs` 2027 takvimi + test (F-24).

**TS / altyapı:** `package.json` (ad, `dev --hostname`, 13 paket kaldırıldı, `@types/node` eklendi) · `package-lock.json` · `bun.lock` silindi · `.gitignore` · `.dockerignore` · `docker-compose.yml` · `Dockerfile` (önceki tur: `RUSTUP_TOOLCHAIN`; bu tur: `useradd`) · `.env` (yer tutucular yorum) · `.env.example` · `tsconfig.json` · `eslint.config.mjs` · `playwright.config.mjs` (önceki tur) · `src/app/api/stream/route.ts` (F-38) · `src/components/terminal/studio/hedge-tab.tsx` (F-27) · `src/lib/engine-types/bots.ts` · `README.md` · `docs/` iki yeni dosya.

---

## 5. Doğrulama matrisi (düzeltmeler sonrası)

| Kontrol | Sonuç |
|---|---|
| Rust derleme (release, pinned 1.99.1, `--locked`) | ✅ |
| Rust workspace testleri | ✅ 409/409 (`event_count` testi yeni takvimle güncellendi, 2 yeni stale iddiası eklendi) |
| clippy (all-targets) | ✅ 0 error; 144 uyarı, **0 correctness/suspicious** (hepsi stil/perf) |
| cargo audit | ✅ 0 açık; 3 uyarı (chrono, rustls-pemfile bakımsız; pin-project-lite yanked) |
| tsc `--noEmit` | ✅ (`noImplicitAny` artık açık) |
| eslint | ✅ 0 hata; 39 uyarı (artık görünür: 29 unused, 7 exhaustive-deps, 3 test) |
| UI unit | ✅ 46/46 |
| Playwright e2e (masaüstü/mobil/dar/tablet) | ✅ 52/52 |
| npm audit | ✅ 0 |
| Docker üretim derlemesi + non-root | ✅ `uid=10001(dca)` |
| Konteyner sağlık/auth/mod | ✅ testnet/demo, `Mainnet Allowed: 0`, korumalı uçlar 401 |

---

## 6. Birleşik yol haritası

### Faz 0 — Şimdi (S): süreç ve ortam
1. Çalışma ağacını mantıksal commit'lere böl (altyapı / Rust düzeltmeleri / bağımlılık), itele. **Kabul:** temiz `git status`, CI yeşil.
2. (Bu makine) `.local-runtime` ACL'sini yönetici terminalinde düzelt: `takeown /f .local-runtime /r /d y` + `icacls .local-runtime /grant:r "%USERNAME%:(OI)(CI)F" /t`; `git config --global --add safe.directory D:/project/yeni-dca-bot`. Rust + VS Build Tools kurulunca `npm run local:start` yolu açılır.
3. `DCA_TRUSTED_CLIENT_IP_HEADER` compose varsayılanını boşaltın (yalnız Cloudflare Tunnel profilinde açın) — CF dışı ingress'te login throttle taklit edilebilir (F-36).

### Faz 1 — P0 muhasebe/emir güvenliği (L) — LIVE öncesi ZORUNLU
- **F-03:** hedge bacağının `orderLinkId` dizisi bot-geneli monotonik olsun (`DcaEngine` sekans tabanı); kapanış defteri bacak kimliği taşısın (`deal_no` ofseti veya `Action::DealClosed{leg}` + `UNIQUE(bot_id, leg, deal_no)` migrasyonu). **Kabul:** 2+ hedge spawn farklı `orderLinkId`, her hedge kapanışı defterde ayrı satır; mevcut DB'lerde migrasyon testi.
- **F-21:** `fills` budaması açık emri/deali olan botlara dokunmasın; `fill_exists` DB hatasında `Err`; `persist_fill` hatası yutulmasın. **Kabul:** dedupe kırılma senaryosu için negatif test.
- **F-01/F-02 regresyon testleri:** hedge likidasyonunda ana mirror değişmez; yinelenen `fill_key` sıfır yan etki (ZCode düzeltmeleri testle sabitlensin).

### Faz 2 — Borsa adaptörleri ve LIVE restart semantiği (L) — LIVE öncesi ZORUNLU
- Bybit: `feeCurrency` bazlı spot ücret çevirimi (F-05), coin/UTA bakiye ayrımı (F-10).
- OKX: `fee`/`feeCcy` + `/api/v5/trade/fills` `executions()` (F-06), `set-leverage` `posSide` (F-07), yapısal hata sınıfı `DefinitiveReject/Unknown` (F-08).
- LIVE `ADD_FUNDS` (`-MANUALADD-`, `upsert_live_order`, TP yenileme), `STOP` açık emir iptali, `-closeall-` restart tanıma (F-15).
- **Kabul (her borsa, kendi Demo/Testnet hesabıyla):** timeout → aynı `orderLinkId` ile sorgu (çift emir yok), kısmi dolum, iptal retry, rate limit, WS kopuşu, fee/funding/pozisyon/PNL uzlaştırması, yabancı pozisyon sahiplenilmiyor, restart/restore + kill-switch bağlantı kesintisiyle.

### Faz 3 — Finans matematiği, Pine, strateji (M)
- `realized_net == Δequity` muhasebe değişmezi (F-11) DCA/Grid/Hedge için 0 sapma; `profit_factor` gerçek hesap; hedge ana bacak funding + birleşik `daily_dd_breaker` (F-31).
- Pine: kalıcı `TaState` ile doğru EMA/RMA/ATR (F-12), `parser.rs` isimli argüman `(`/`-` (F-13 kalan); TradingView referans vektörü testi.
- Strateji: `note_safety_order_unplaced(level)` (F-17), `InfinityGrid` emir kilidi + `apply_trail_shift` pozitiflik (F-19), hedge `safety_order_size·ρ` + `cooldown_bars=0` kilit (F-20), `deals.rs` kayıtlı `net_pnl` + LIMIT (F-22), `calc_dca` negatif kaldıraç (F-23 kalan), `backtest_cert` sınırları + `parity` venue (F-32).
- **Şüphe:** 500+ aralarında asal kısmi dolumda `MAX_BITS` stres testi (F-42).

### Faz 4 — Kararlılık, güvenlik, Next.js (M)
- `list_keys` kilidi bırakıp Argon2id'yi `spawn_blocking`'de + `.unwrap()` kaldırma (F-25); `Vault::new` min entropi + `-wal`/`-shm` 0600 (F-37); Telegram kaçışı (F-35); `dca_signals` `&[f64]` + `is_finite` (F-33); ölü telemetri hizalaması (F-34).
- Özet exposure'ı bacak bazlı yap (`position_direction`) (F-28 kalan); `create_bot`/`delete_bot` tutarlılığı (F-30).
- UI: `usePoll` AbortController, `closed-deals`/`daily-pnl` iptal (F-38 kalan); `studio.tsx` ilkel bağımlılıklar + `bot.venue`, `config-tab` `deviation_pct`, `tv-chart` marker sırası, `settings` `engineFetch` (F-39); `risk-warnings` sayısal ayrıştırma, forensics `bot_id` filtresi (F-40); 39 lint uyarısını temizle, sonra `exhaustive-deps`/`no-unused-vars`'ı `error` yap (F-41).
- `reactStrictMode: true`; HSTS'yi yalnız TLS arkasında gönder (F-41).

### Faz 5 — Hijyen ve kalite kapıları (S)
- ~30 kullanılmayan shadcn `ui/*` dosyası + bunların taşıdığı radix/recharts/cmdk/embla/react-day-picker bağımlılıkları (`npx shadcn add` ile geri alınabilir).
- clippy 144 uyarıyı modül modül azalt, sonra CI'da zorunlu; `cargo fmt` ayrı gözden geçirilebilir dilimler.
- `chrono`/`rustls-pemfile` alternatifleri, `pin-project-lite` yanked; README kalan esnek iddialar (F-44: `XTransformPort`, `target_profit_pct` birim örneği, "anahtarsız /api/stream").
- CI'a `cargo audit` ve `npm audit` (var) yanında **takvim stale uyarısı** eklenmeli (F-24 tekrarı için).

### LIVE (gerçek para) öncesi ZORUNLU
F-03, F-05, F-06, F-07, F-08, F-10, F-15, F-21 + Faz 2 Demo/Testnet kabulü + temiz commit üzerinde tüm kapılar yeşil. İlk LIVE: düşük notional, tek strateji, operatör gözetimi.

---

## 7. LIVE hazırlık kararı

**LIVE emir yolu AÇILMAMALIDIR.** Bu oturumda 14 motor hatası ve tüm ortam/altyapı hataları kapandı, ancak hedge muhasebesi (F-03), Bybit/OKX ücret/kaldıraç/hata sınıflaması (F-05..F-08, F-10), LIVE restart semantiği (F-15) ve `fills` dedupe fail-open'i (F-21) açık; bunlar yalnızca borsaların kendi Demo/Testnet ortamlarında uçtan uca kanıtlanabilir. PAPER ve yerel API katmanı sağlam; motor, UI ve altyapı bu denetimle tekrar doğrulanmıştır.

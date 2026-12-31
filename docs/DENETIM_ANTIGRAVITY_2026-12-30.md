<!-- Ham çıktı: Antigravity CLI (agy 1.6.6, gemini-helium-xhigh, --mode plan, salt-okunur), 30 Aralık 2026 22:44-22:52, 8,5 dk. Dosya değişikliği yapılmadı (sha1 + git status doğrulandı). Bulguların ZCode tarafından yapılan bağımsız doğrulaması ve düzeltme durumu: DENETIM_KARSILASTIRMA_VE_YOL_HARITASI_2026-12-30.md -->

# DCABOT v3.0 — Bağımsız Kapsamlı Denetim Raporu ve Yol Haritası

> **Çalışma kipi:** Salt okunur (hiçbir dosya oluşturulmadı, değiştirilmedi, silinmedi; çalışan `dcabot-terminal` Docker konteynerine dokunulmadı).  
> **Denetim tarihi:** 30 Aralık 2026  
> **Kapsam:** `mini-services/dca-core` (8 Rust crate), `src/` (Next.js 16 terminali), altyapı/CI/betikler, bağımlılıklar, test kapsamı ve `docs/` altındaki önceki denetim raporlarının kod üzerinden doğrulaması.

---

## 1. Yönetici özeti

DCABOT v3.0 güçlü bir çekirdek mimariye sahiptir: 4096-bit rasyonel kesir katmanı (`dca_math`), fail-closed `DCA_ALLOW_MAINNET=1` kapısı, `dca_server` tarafında sabit-zamanlı Bearer doğrulaması, SSRF korumalı HTTPS istemcisi, Docker non-root (`uid=10001`) çalışması ve genişleyen test tabanı (404–409 Rust testi, 46 UI birim testi, 52 Playwright testi) gerçek mühendislik emeği göstermektedir. Buna karşılık **24 Aralık 2026 tarihli önceki denetim raporunun "doğrulanmış P0 çalışma zamanı hatası saptanmadı" sonucu kodda doğrulanmamıştır**: para muhasebesini, hedge yaşam döngüsünü, borsa adaptörlerini ve fail-closed izin kapılarını doğrudan etkileyen **birden fazla P0 ve çok sayıda P1 kusur hâlâ canlı kodda açıktır**. Özellikle **LIVE (gerçek para) emir yolu şu anki hâliyle güvenli değildir**. Mevcut çalışma ağacı ayrıca 50'den fazla commitlenmemiş değişiklik ve izlenmeyen dosyalar (`git status --short`) barındırmaktadır; bu nedenle çalışan konteyner ile depo durumunun birebir aynı olduğu garanti edilemez.

**En kritik 10 bulgu:**

1. **P0 — Hedge bacak likidasyonu ANA (main) bacağı sıfırlar/bozar** (`dca_kernel/src/lib.rs`, `dca_server/src/engine.rs:856-857`): `force_close` ürettiği `LIQ-{ts}` kimliğinde `-hedge-` öneki olmadığı için hedge bacağının likidasyon dolumu `main` bacağına yönlendirilir.
2. **P0 — `dca.rs` ve `grid.rs` yinelenen `fill_key` korumasını yok sayar** (`dca_strategy/src/dca.rs:1165-1167`, `dca_strategy/src/grid.rs:481`): `apply_fill` dönüş değeri (`Ok(bool)` / `Err`) `let _ = ...` ile atılır; yinelenen dolum ücret, sayaç ve çift emir üretimini tetikler.
3. **P0 — Hedge `deal_seq = 1` sabiti ve `deals` defteri çakışması** (`dca_strategy/src/hedge.rs:291`, `dca_server/src/engine.rs:1998`, `dca_server/src/store.rs:71`): Her yeni koruma hedge'i aynı `orderLinkId` (`{bot}-hedge-1-BASE-0`) ve aynı `deal_no=1` ile üretilir; `deals` tablosunda `UNIQUE(bot_id, deal_no)` yoktur ve ana/hedge deal #1 çakışıp hedge deal'ları sessizce düşer.
4. **P1 — Selfcheck #22 OKX izin kontrolünü yapmadan `"PASS"` döner** (`dca_server/src/main.rs:5490-5498`): `can_withdraw` ve `read_only` denetlenmez, `hard_fail` set edilmez (Bybit/Binance kontrollerinin aksine).
5. **P1 — Bybit spot alış komisyonunu `feeCurrency` kontrolü olmadan `execPrice` ile çarpar** (`dca_exchange/src/bybit.rs:635-646`): Komisyon quote (USDT) olarak kesildiğinde ücret `execPrice` katı (BTC'de ~100.000×) şişer.
6. **P1 — OKX adaptöründe resmi API v5 uyumsuzlukları** (`dca_exchange/src/okx.rs:989,1047,1187`): `accFillFee` yerine OKX v5 alanı `fee` olduğu için komisyon hep `None` kalır; `set-leverage` çağrısı `isolated` + `long_short_mode` altında zorunlu `posSide` alanını göndermez.
7. **P1 — `dca_kernel` `realized_net` giriş komisyonlarını düşmez** (`dca_kernel/src/lib.rs:840-856`): `realized_fees` yalnız `!is_add` (çıkış) komisyonlarını topladığı için gerçekleşen net kâr her işlemde giriş ücreti kadar fazla raporlanır.
8. **P1 — `dca_pine::ema_of` formülü bozuktur (`ta.ema`, `ta.rma`, `ta.atr`)** (`dca_pine/src/eval.rs:1187-1224`): Kayan pencere son `len` elemanı ortalayıp ardından aynı pencerenin `start+1..` dilimini kendi üzerine geri yumuşatır; Pine strateji testleri ve sinyalleri hatalı üretilir.
9. **P1 — LIVE `ADD_FUNDS`, `STOP` ve kill-switch iptal boşlukları** (`dca_server/src/main.rs:3367-3442`, `dca_server/src/engine.rs:1586-1588`): LIVE `ADD_FUNDS` restart sonrası `Reduce` sayılır ve yeni TP hesaplamaz; `STOP` açık borsa emirlerini iptal etmez; kill-switch iptal öneki `HedgeEngine` `-main-SAFETY-` emirlerini kaçırır.
10. **P1 — Makro kara pencere takvimi Aralık 2026'da sona eriyor** (`dca_math/src/macro_calendar.rs:19-28,96`): 30 Aralık 2026 itibarıyla ileri tarihli hiçbir FOMC/CPI olayı yoktur; 2027 boyunca Gate 7 sessizce fail-open (`no-op`) olacaktır.

---

## 2. Bulgular

| ID | Şiddet | Kategori | Dosya:satır | Kanıt | Durum | Öneri |
|---|---|---|---|---|---|---|
| F-01 | P0 | Hedge / Emir Yolu | `dca_server/src/engine.rs:856-857` | `rt.engine_kind.on_fill(&hfill)`; `force_close` `LIQ-{ts}` üretiyor, `-hedge-` öneki yok | DOĞRULANDI | `force_close` çıktısına bacak öneki ekleyin veya `on_fill_leg` yerine açık leg enum'u ile yönlendirin |
| F-02 | P0 | Muhasebe / Idempotensi | `dca_strategy/src/dca.rs:1165-1167`; `dca_strategy/src/grid.rs:481` | `let _ = self.mirror.apply_fill(...)` | DOĞRULANDI | `Ok(false)` (duplicate) ve `Err` durumunda erken dönüş yapın; yan etkileri yalnızca `Ok(true)` sonrası çalıştırın |
| F-03 | P0 | Hedge / Kalıcılık | `dca_strategy/src/hedge.rs:291`; `dca_server/src/engine.rs:1998`; `dca_server/src/store.rs:71` | `h.deal_seq = 1;` sabit; `insert_closed_deal_once` ana `rt.bot_id` kullanır; `deals` tablosunda `UNIQUE(bot_id, deal_no)` yok | DOĞRULANDI | `spawn_count`/monotonik sayaçla `deal_seq` üretin; `deals` anahtarına bacak kimliği (`leg`) ve `UNIQUE(bot_id, deal_no)` ekleyin |
| F-04 | P1 | Fail-Closed / İzinler | `dca_server/src/main.rs:5490-5498` | `Ok(p) => push!(22, ..., "PASS", ...)` (`can_withdraw`/`read_only`/`hard_fail` yok) | DOĞRULANDI | Bybit/Binance selfcheck'teki gibi `p.can_withdraw`, `p.read_only` ve `hard_fail = true` denetimlerini ekleyin |
| F-05 | P1 | Borsa / Ücret | `dca_exchange/src/bybit.rs:635-646` | `("spot", "Buy") => Some(fee.mul(&exec_price)...)` (`feeCurrency` okunmuyor) | DOĞRULANDI | `feeCurrency` alanını okuyun; yalnızca base coin ise `execPrice` ile çevirin, bilinmiyorsa fail-closed hata verin |
| F-06 | P1 | Borsa / OKX v5 | `dca_exchange/src/okx.rs:989,1047` | `item.get("accFillFee")` / `d.get("accFillFee")` | DOĞRULANDI | Resmi OKX v5 alanı `fee` (ve `feeCcy`) kullanılmalı; ayrıca `executions()` (`/api/v5/trade/fills`) uygulanmalı |
| F-07 | P1 | Borsa / OKX v5 | `dca_exchange/src/okx.rs:1187-1192` | `set-leverage` gövdesinde `mgnMode: "isolated"` var, `posSide` yok | DOĞRULANDI | `long_short_mode` + `isolated` için `posSide: "long"` ve `"short"` ayrı çağrılarını gönderin |
| F-08 | P1 | Borsa / Çift Emir Riski | `dca_exchange/src/okx.rs:850-855` | `err.contains("sCode=") \|\| err.contains("code=")` | DOĞRULANDI | Hata sınıflandırmasını string araması yerine yapısal enum (`DefinitiveReject` / `Unknown`) ile yapın |
| F-09 | P1 | Borsa / IP Kısıtı | `dca_exchange/src/lib.rs:371` | `!p.ips.is_empty()` var; joker `"*"` filtresi yok | DOĞRULANDI | `bybit.rs`/`okx.rs` ve `validate_live_trade_permissions` içinde `"*"`, `"0.0.0.0/0"`, `"::/0"` girdilerini reddedin |
| F-10 | P1 | Borsa / Cüzdan | `dca_exchange/src/bybit.rs:1033-1043` | `totalAvailableBalance` (hesap geneli USD) ile coin `availableToWithdraw` karıştırılıyor | DOĞRULANDI | Coin bazlı sorgu ile hesap geneli kullanılabilir teminatı ayrı alanlarda döndürün |
| F-11 | P1 | Para Matematiği | `dca_kernel/src/lib.rs:840-856` | `if !is_add { self.realized_fees = self.realized_fees.add(&fee)... }` | DOĞRULANDI | Kapanışta oransal giriş ücretini de `realized_fees`/`realized_net` hesabına katın; equity ile mutabık test yazın |
| F-12 | P1 | Pine Matematiği | `dca_pine/src/eval.rs:1187-1224` | `seed_w = &ring[start..]` ardından `ring.iter().skip(start + 1)` | DOĞRULANDI | EMA/RMA durumunu düğüm başına kalıcı (`TaState`) tutun veya tohumu ilk `len` bardan alıp yalnız sonraki barları yumuşatın |
| F-13 | P1 | Pine Matematiği | `dca_pine/src/eval.rs:897-905` | `ta.stoch` 1 ve 2. argümanları (`high`, `low`) yok sayıp hep `cur_bar.high/low` kullanıyor | DOĞRULANDI | `eval_arg(args, 1)` ve `eval_arg(args, 2)` okuyun; `parser.rs:744` isimli argümanda `-`/`(` desteğini düzeltin |
| F-14 | P1 | Risk / Likidasyon | `dca_server/src/engine.rs:904`; `dca_strategy/src/backtest.rs:900` | `if leverage <= Fraction::one()` likidasyonu atlıyor | DOĞRULANDI | 1x **Short** pozisyonlar ~2× fiyatta likit olur; koşulu `is_spot \|\| (direction == 1 && leverage <= 1)` yapın |
| F-15 | P1 | Emir Yolu / Restart | `dca_server/src/main.rs:3442,3763,1566` | LIVE `ADD_FUNDS` `-MANUAL-` (restart'ta `Reduce`), Grid `CLOSE_ALL` `-closeall-` (tanınmıyor) | DOĞRULANDI | `ADD_FUNDS` için `-MANUALADD-` + `upsert_live_order` + `save_runtime_state` + TP yeniden hesabı; `restored_order_semantics`'te tüm önekleri eşleştirin |
| F-16 | P1 | Emir Yolu / Kill-Switch | `dca_server/src/engine.rs:1586-1588` | `main_safety_prefix = format!("{}-SAFETY-", rt.bot_id)` | DOĞRULANDI | Hedge ana bacağı `{bot_id}-main-SAFETY-` önekini de kontrol edip `note_all_safety_cancelled_leg(false)` çağırın |
| F-17 | P1 | Strateji / DCA | `dca_strategy/src/dca.rs:699-704` | `note_safety_order_unplaced` hangi seviye düştüyse bakmadan `next_level_to_place -= 1` | DOĞRULANDI | Başarısız `level_index`'i kuyrukta/kümede tutarak doğrudan o seviyeyi yeniden deneyin |
| F-18 | P1 | Strateji / DCA | `dca_strategy/src/dca.rs:442-449` | `stop_loss_pct` `0 < SL <= 1` kabul edilir; `compute_sl_for` Long'da `>= 1.0` reddeder | DOĞRULANDI | Üst sınırı tek yerde `< 1.0` (Long için) zorlayıp SL'siz deal açılmasını engelleyin |
| F-19 | P1 | Strateji / Grid | `dca_strategy/src/grid.rs:366,398,441` | `InfinityGrid` her bar yinelenen `PlaceMarket` ve izlenmeyen emir; `apply_trail_shift` pozitiflik kontrolü yok | DOĞRULANDI | Bekleyen `INF` emri varken yeni emir üretmeyin; `order_level`'e kaydedin; `qty <= 0` ve fiyat `<= 0` reddedin |
| F-20 | P1 | Strateji / Hedge | `dca_strategy/src/hedge.rs:73-75,228` | `base_order_size` `rho` ile çarpılıyor ama `safety_order_size` ölçeklenmiyor; `cooldown_bars=0` kilit riski | DOĞRULANDI | `safety_order_size` değerini de `rho` ile ölçekleyin; `Closing` fazında ana bacağın erken yeni deal açmasını engelleyin |
| F-21 | P1 | Kalıcılık / Dedup | `dca_server/src/engine.rs:2453,2462-2470` | Global `DELETE FROM fills ... LIMIT 50000` ve `fill_exists` `unwrap_or(0)` (fail-open) | DOĞRULANDI | Açık emri/deal'i olan botların fill'lerini budamayın; DB hatasında `fill_exists` `Err` döndürüp durdurmalı |
| F-22 | P1 | Muhasebe / Defter | `dca_server/src/deals.rs:189,220-221,630` | `deals` tablosu `SELECT`'inde `net_pnl` yok (f64 yeniden hesap); `events` `LIKE '%deal closed%'` `LIMIT`'siz; DB hatası `if let Ok` ile yutuluyor | DOĞRULANDI | Kayıtlı `net_pnl` kolonunu okuyun; `events` yedeğini sınırlandırıp açık schema ile ayırın; hata durumunda 500 döndürün |
| F-23 | P1 | DoS / Matematik | `dca_server/src/routes_calc.rs:184,187`; `dca_math/src/m15_m20.rs:28,60,80` | `calc_grid`'de `req.levels` üst sınırı yok (`BigInt::pow` DoS); `(&maker, &maker)` asimetrik değil | DOĞRULANDI | `req.levels` değerini `[2, 500]` aralığına sınırlayın; `fee_breaker_min_step(&maker, &taker)` kullanın |
| F-24 | P1 | Risk / Makro Takvim | `dca_math/src/macro_calendar.rs:19-28,96` | FOMC/CPI sabit listesi 9–10 Aralık 2026'da bitiyor | DOĞRULANDI | 2027 resmi Fed/BLS takvimini ekleyin ve LIVE modda `is_stale()` durumunda fail-closed veya zorunlu uyarı/kilit uygulayın |
| F-25 | P1 | Kararlılık / Panik | `dca_server/src/main.rs:7105-7133` | `list_keys` DB kilidi altında Argon2id decrypt + `stmt.query_map(...).unwrap()` | DOĞRULANDI | Şifreli satırları okuyup kilidi bırakın, Argon2id işlemini `spawn_blocking`'de yapın; `.unwrap()` kaldırın |
| F-26 | P1 | Kararlılık / Panik | `dca_server/src/ai.rs:745` | `ctx_s.truncate(9000)` çok baytlı UTF-8 karakterde panikler | DOĞRULANDI | Türkçe metinler dahil güvenli kesme için `char_indices()` kullanın |
| F-27 | P1 | Wire / UI Para Gösterimi | `src/components/terminal/studio/hedge-tab.tsx:40,99-102,117-120` | `"n/d"` kesir stringleri `fracToNum()` yerine `Number()` ile okunuyor (`NaN` → `0`) | DOĞRULANDI | Tüm alanlarda `fracToNum()` kullanın |
| F-28 | P1 | Özet / Exposure | `dca_server/src/main.rs:2046,2096` | `k.contains("HEDGE")` ana LONG bacağı `shortExposure`'a ekliyor; `engineUptimeS: 0` | DOĞRULANDI | Yönü `position_direction` ile ayırın; gerçek uptime hesaplayın |
| F-29 | P2 | Wire / Büyük Kesir | `src/lib/format.ts:15`; `dca_server/src/main.rs:1911` | `Number(parts[0])` ve `f64::from_str` >1024-bit kesirlerde `Infinity/NaN` → `"—"` / `null` | DOĞRULANDI | API'de ek ondalık display alanı veya istemcide `BigInt` ölçeklemeli dönüşüm kullanın |
| F-30 | P2 | Borsa / Doğrulama | `dca_server/src/main.rs:2532,3334` | `create_bot` M03 `start_cash * leverage`; `delete_bot` olmayan `runtime_state` tablosuna `DELETE` | DOĞRULANDI | Vadeli M03 teminatını gerçek `start_cash` ile sınırlayın; ölü SQL satırını temizleyin |
| F-31 | P2 | Backtest / Parite | `dca_strategy/src/backtest.rs:461,521,868`; `dca_server/src/main.rs:4682` | Hedge ana bacak funding uygulanmıyor, `daily_dd_breaker` hedge'i yoksayıyor, `profit_factor: "n/a"`; `parity` hep `app.bybit` | DOĞRULANDI | Hedge ana bacak funding + birleşik equity breaker + PF hesabı ekleyin; `parity`'de botun gerçek venue'sünü kullanın |
| F-32 | P2 | Backtest / DoS | `dca_server/src/main.rs:4317`; `dca_server/src/routes_backtest.rs:220` | `backtest_cert`'te `max_safety_orders`/`grid_levels` sınırı ve `validate_pine()` yok; `routes_backtest` `Crypto24_7` sabit | DOĞRULANDI | `create_bot` sınırlarını `backtest`/`backtest_cert`'te ortaklaştırın; `cfg.risk_policy.session_type` kullanın |
| F-33 | P2 | Async / Performans | `dca_signals/src/engine.rs:259,445` | `self.cached.get(&key)` her bar tüm `Vec<f64>` klonluyor (`O(N²)`); `std_dev` `NaN` geçişi | DOĞRULANDI | Slice/referans (`&[f64]`) döndürün; `if !sd.is_finite() \|\| sd <= 0.0 \|\| sd > 10.0` kontrolü ekleyin |
| F-34 | P2 | Gözlemlenebilirlik / Veri | `dca_server/src/forensics.rs:184`; `dca_server/src/memory.rs:83-85`; `dca_server/src/dryrun.rs:135`; `dca_server/src/indicators.rs:187` | `gate='TICK'` artık yazılmıyor; `memory.rs` rasyonel parse etmiyor; `dryrun` `"spot"` sabit; `indicators` `"BYBIT"` sabit notu | DOĞRULANDI | İlgili sorgu/not/parametreleri güncel motor şemasına hizalayın |
| F-35 | P2 | Bildirim / SSE | `dca_server/src/main.rs:1149,7296` | Telegram `parse_mode: "Markdown"` kaçışsız veri enjeksiyonu; `stream::select` olay sırası/kimliği karışımı | DOĞRULANDI | Markdown kaçışı yapın veya `HTML` + escape kullanın; replay tamamlandıktan sonra canlı akışa geçin |
| F-36 | P2 | Güvenlik / Altyapı | `docker-compose.yml:40`; `.env.example:59`; `.dockerignore` | `DCA_TRUSTED_CLIENT_IP_HEADER` varsayılanı `cf-connecting-ip`; `DCA_PORTFOLIO_MAX_DAILY_LOSS_PCT` ölü değişken; `.dockerignore`'da `.audit-runtime/`, `backups/`, `*.sqlite3*` eksik | DOĞRULANDI | Başlık varsayılanını boş yapın (yalnız Tunnel profilinde açın); ölü env'i kaldırın; `.dockerignore`'u sıkılaştırın |
| F-37 | P2 | Kalıcılık / Kasa | `dca_server/src/store.rs:266,308` | `Vault::new` boş olmayan her kısa anahtarı kabul ediyor; `secure_database_file` `-wal`/`-shm` dosyalarına `0o600` uygulamıyor | DOĞRULANDI | Minimum entropi/uzunluk kapısı koyun ve `-wal`/`-shm` izinlerini de kısıtlayın |
| F-38 | P2 | Next.js / Veri Yarışı | `src/hooks/engine-stream.ts`; `src/components/terminal/closed-deals.tsx:85`; `src/components/terminal/daily-pnl-chart.tsx:41`; `src/app/api/stream/route.ts` | `usePoll` ortak `busy.current` + `AbortController` yok; `closed-deals`/`daily-pnl` iptalsiz fetch; `/api/stream` `Last-Event-ID` iletmiyor | DOĞRULANDI | Her istek için `AbortController` kullanın; `/api/stream`'de `Last-Event-ID` başlığını motora aktarın |
| F-39 | P2 | Next.js / Hook & API | `src/components/terminal/studio.tsx:336,366`; `src/components/terminal/studio/config-tab.tsx:54-68`; `src/components/terminal/tv-chart.tsx:307,352,395`; `src/components/terminal/settings.tsx:130,140` | `studio.tsx` eksik deps ve `bot.venue` yok; `config-tab` `bot.config.deviation_pct` okumuyor; `tv-chart` sırasız marker / eksik `compact` bağımlılığı; `settings` ham `fetch` | DOĞRULANDI | İlkel bağımlılık + `bot.venue` geçin; marker'ları zaman sırasına dizin; `engineFetch` kullanın |
| F-40 | P2 | Next.js / Risk Uyarıları | `src/lib/risk-warnings.ts:89`; `src/components/terminal/forensics.tsx:34`; `src/components/terminal/wizard.tsx:440-443` | `=== "0"` `"0.0"`/`""`'ı kaçırıyor; global 50 iz istemcide filtreleniyor; `tick_size` `Number()`/`String()` bilimsel gösterime dönebilir | DOĞRULANDI | Sayısal ayrıştırma yapın; `apiForensicsTraces` uç noktasına `bot_id` filtresi ekleyin; string'i doğrudan taşıyın |
| F-41 | P2 | CI / Kalite Kapıları | `eslint.config.mjs:11-45`; `next.config.ts:14,29`; `tsconfig.json:12`; `.github/workflows/ci.yml:59` | ESLint neredeyse tüm kuralları kapatmış; `reactStrictMode: false`; HSTS HTTP üretimde de gönderiliyor; `noImplicitAny: false`; `clippy` advisory | DOĞRULANDI | Kritik kuralları (`exhaustive-deps`, `no-undef`, `no-unreachable`) kademeli açın; HSTS'yi TLS arkasına sınırlayın; clippy'yi zorunlu yapın |
| F-42 | P2 | Rasyonel Büyüme / WAC | `dca_math/src/m04.rs`; `dca_math/src/fraction.rs:16-17,56` | Çok sayıda aralarında asal kısmi dolumda payda `MAX_BITS=4096` sınırına dayanabilir; `from_decimal_str` `10^frac_len`'i `MAX_BITS` öncesi hesaplıyor | ŞÜPHE | Stres testiyle 500+ kısmi dolumda `MAX_BITS` taşmasını ölçün; parser'da `frac_len` üst sınırı koyun |
| F-43 | P3 | Bağımlılıklar / Şablon | `package.json`; `bun.lock` + `package-lock.json`; `dev*.log` | 14 kullanılmayan paket (`z-ai-web-dev-sdk` dahil); çift kilit dosyası; kök dizinde eski log dosyaları; `"name": "nextjs_tailwind_shadcn_ts"` | DOĞRULANDI | Kullanılmayan paketleri ve eski `bun.lock`/log dosyalarını temizleyin; paket adını güncelleyin |
| F-44 | P3 | Belgeler / Test Kalitesi | `README.md:44,66,99,125,142,171,184`; `src/lib/bot-defaults.ts:183`; `mini-services/dca-core/crates/dca_strategy/tests/finance_math_verification.rs:146-176` | README'de eski `296` test, `XTransformPort`, `5-Adım`, `"target_profit_pct": "1"` (%100), `"anahtarsız /api/stream"` iddiaları; gevşek/erken-return testler | DOĞRULANDI | README ve yorumları gerçek kodla eşitleyin; gevşek test iddialarını sıkılaştırın |

### Bulgu Açıklamaları

**F-01 (P0 — Hedge likidasyon yönlendirmesi):** `dca_kernel::SimulationStepper::force_close` ürettiği `order_id` değerini `LIQ-{ts}` biçiminde oluşturur ve `{bot_id}-hedge` öneki içermez. `dca_server/src/engine.rs:856-857` hedge bacağı likit olduğunda `rt.engine_kind.on_fill(&hfill)` çağrısını yapar; önek eşleşmediği için olay `HedgeEngine` içinde ana bacağa (`self.main`) düşer. Sonuçta hedge bacağı `hedge_stepper` tarafında kapanırken ana bacak mirror'ı yanlışlıkla sıfırlanır veya bozulur. Vadeli hedge stratejisinde tek likidasyon olayı tüm pozisyon muhasebesini ve sonraki emirleri bozar. Düzeltme olarak `on_fill` yerine açık bacak kimliği alan `on_fill_leg_explicit(Leg::Hedge, &fill)` çağrılmalı ve `LIQ` kayıtları bacak öneki taşımalıdır.

**F-02 (P0 — Duplicate `fill_key` yok sayılması):** Hem `dca_strategy/src/dca.rs:1165-1167` hem `dca_strategy/src/grid.rs:481` `self.mirror.apply_fill(...)` dönüş değerini (`Result<bool, _>`) `let _ = ...` ile atar. `PositionState::apply_fill` yinelenen `fill_key` geldiğinde `Ok(false)` döndürüp kendi durumunu korusa bile strateji motoru hemen ardından `deal_fees`, `filled_safety`, `closed_qty_accum`, `cumulative_fees`, `deals_closed`, `wins` sayaçlarını artırır ve yinelenen opener/closer/TP emirleri üretir. Kısmi dolumda veya yeniden başlatma/uzlaştırma tekrarında bu durum çift emir ve hatalı PnL üretir. `apply_fill` `Ok(true)` dönmeden hiçbir yan etki çalışmamalıdır. Ayrıca `dca.rs` ilk kısmi BASE dolumunda hemen `Open` fazına geçer ve sonraki parçalar için merdiven/TP/SL'yi yeniden hesaplamaz; `grid.rs` ise kısmi closer dolumlarında her parçada `deals_closed` artırıp birden çok opener kurar.

**F-03 (P0 — Hedge `deal_seq = 1` sabiti ve `deals` defteri çakışması):** `dca_strategy/src/hedge.rs:291` her koruma hedge'i açılışında `h.deal_seq = 1` atar; bu nedenle 2. ve sonraki spawn'larda aynı `orderLinkId` (`{bot}-hedge-1-BASE-0`) yeniden kullanılır ve borsa tarafında duplicate client ID reddine veya eski emirle karışmaya yol açar. Ayrıca `dca_server/src/engine.rs:1998` `insert_closed_deal_once` çağrısında bacak kimliği yerine ana `&rt.bot_id` değerini geçirir; `deals` tablosu (`store.rs:71`) `UNIQUE(bot_id, deal_no)` kısıtına sahip değildir. Ana bacağın 1 numaralı deal'ı ile hedge bacağının 1 numaralı deal'ı çakıştığında hedge kapanışları kalıcı defterden sessizce düşer. `deal_seq` monotonik sayaçtan üretilmeli ve şema `(bot_id, leg, deal_no)` üzerinde benzersiz olmalıdır.

**F-04 (P1 — Selfcheck #22 OKX izin kontrolsüz `"PASS"`):** `dca_server/src/main.rs:5490-5498` içinde `app.okx.key_permissions(&creds)` yalnızca `Ok(p)` döndüğü için kontrol #22'yi `"PASS"` işaretler. Bybit (#14/#15) ve Binance (#19) kontrollerinden farklı olarak `p.can_withdraw`, `p.read_only` ve `hard_fail = true` hiç kontrol edilmez. Ayrıca madde #2 (`"8 fail-closed gate aktif"`, `main.rs:4982`) koşulsuz sabit `"PASS"` basmaktadır. Selfcheck sonucuna güvenen bir operatör, çekim yetkili veya salt-okunur OKX anahtarını güvenli sanabilir.

**F-05 (P1 — Bybit spot alış komisyonu şişirmesi):** `dca_exchange/src/bybit.rs:635-646` `("spot", "Buy")` eşleşmesinde `feeCurrency` alanını hiç okumadan `execFee` değerini koşulsuz `execPrice` ile çarpar. Bybit v5 `/v5/execution/list` belgelerine göre komisyon *genellikle* base coin'den kesilir ancak kupon, VIP veya özel yapılandırmada quote (USDT) olabilir. Quote komisyon kesildiğinde örneğin 10 USDT ücret BTCUSDT 100.000 fiyatında 1.000.000 USDT olarak muhasebeleşir ve net PnL ile sermayeyi tamamen bozar. `feeCurrency` açıkça okunmalı ve base/quote ayrımı yapılmalıdır.

**F-06 (P1 — OKX `accFillFee` alan hatası):** `dca_exchange/src/okx.rs:989` ve `1047` emir yanıtlarından `accFillFee` alanını okur. Resmi OKX v5 API belgelerine göre `/api/v5/trade/order` ve `/api/v5/trade/fills` yanıtlarında ücret alanı `fee` (ve para birimi `feeCcy`) olarak döner. Dolayısıyla `cum_exec_fee` gerçek OKX ortamında sürekli `None` kalır ve canlı ücret muhasebesi eksik çalışır. `executions()` varsayılan boş `Ok(vec![])` döndüğü için per-fill uzlaştırma da çalışmaz; `GET /api/v5/trade/fills` entegrasyonu eklenmelidir.

**F-07 (P1 — OKX `set-leverage` `posSide` eksikliği):** `dca_exchange/src/okx.rs:1187-1192` `mgnMode: "isolated"` ile `POST /api/v5/account/set-leverage` gönderirken `posSide` alanını eklemez. Resmi OKX v5 API belgeleri `long_short_mode` altında izole marj için `posSide` (`"long"` veya `"short"`) parametresini zorunlu tutar. Vadeli OKX bot kurulumu/kaldıraç eşitlemesi gerçek hesapta reddedilecektir (not: `okx.rs:826` satırındaki `reduceOnly: true` ise resmi OKX v5 belgelerine göre `long_short_mode`'da geçerlidir ve hata değildir).

**F-08 (P1 — OKX hata sınıflandırmasında string eşleştirme):** `dca_exchange/src/okx.rs:850-855` yanıtın kesin ret mi belirsiz ağ hatası mı olduğunu `err.contains("sCode=") || err.contains("code=")` ile belirler. İçeriğinde `"code="` geçen rastgele bir proxy/HTTP/JSON hatası kesin ret sanılarak yeniden emir gönderimine ve çift emre yol açabilir. Ayrıca `private_once`/`public_get` HTTP durum kodunun `is_success()` olup olmadığını ayrıştırmadan önce kontrol etmez. Yapısal hata tipi kullanılmalıdır.

**F-09 (P1 — Mainnet IP kısıtı joker açığı):** `dca_exchange/src/lib.rs:371` `require_ip_restriction && p.ips.is_empty()` kontrolü yapar; ancak ne `bybit.rs` ne `okx.rs` joker değerleri (`"*"`, `"0.0.0.0/0"`, `"::/0"`) temizler. Borsa panelinde "tüm IP'ler açık" olarak tanımlanan bir anahtar `ips` listesini boş bırakmadığı için mainnet kapısından geçebilir. Doğrulama fonksiyonu bu joker değerleri açıkça reddetmelidir.

**F-10 (P1 — Bybit `wallet()` bakiye karışımı):** `dca_exchange/src/bybit.rs:1033-1043` UTA hesap genelindeki USD bazlı `totalAvailableBalance` ile coin satırındaki `availableToWithdraw` değerinin maksimumunu alır. Coin=`"BTC"` gibi bir sorguda bile hesap genelindeki USD bakiyesi BTC miktarı gibi dönebilir. Sermaye/margin kontrolü yanlış ölçekte çalışmaması için coin bakiyesi ve UTA kullanılabilir teminatı ayrı alanlarda sunulmalıdır.

**F-11 (P1 — `dca_kernel` `realized_fees` giriş ücretini dışlıyor):** `dca_kernel/src/lib.rs:840-856` `realized_fees` toplamına yalnız `!is_add` dolumlarını ekler ve `realized_net = realized_gross - realized_fees - cumulative_funding` hesaplar. Kapanmış bir deal'da nakit bakiyesi (equity) hem giriş hem çıkış komisyonu kadar düşerken `realized_net` yalnız çıkış komisyonunu düşürdüğü için kârlılık sistematik olarak şişer. (Not: `dca.rs` kendi deal-bazlı `deal_fees` toplamını doğru tutsa da kernel seviyesi `realized_net` ve ona bakan özetler hatalıdır.)

**F-12 (P1 — `dca_pine::ema_of` matematiksel olarak bozuk):** `dca_pine/src/eval.rs:1187-1224` her barda `start = ring.len() - len` seçer, `seed_w = &ring[start..]` ile (o bar dâhil) son `len` değerin ortalamasını alır, ardından `ring.iter().skip(start + 1)` ile **aynı pencerenin kalan `len - 1` elemanını** o ortalamayla tekrar yumuşatır. Bu formül `ta.ema`, `ta.rma` ve `ta.atr` fonksiyonlarının üçünü de bozar; hem gelecekteki kapanış bilgisini pencere içi tohumla karıştırır hem de `RING_CAP = 600` sonrasında pencereyi her barda kaydırır. `eval.rs:25` yorumundaki alfa tarifi de koddaki `2/(len+1)` ile çelişmektedir.

**F-13 (P1 — `dca_pine` `ta.stoch` ve isimli argüman parser hatası):** `dca_pine/src/eval.rs:897-905` `ta.stoch(src, high, low, len)` çağrısında `high` ve `low` argümanlarını tamamen yok sayıp `self.cur_bar.high`/`self.cur_bar.low` kullanır; kullanıcı farklı seri geçirirse sessizce yanlış sonuç üretir. Ayrıca `dca_pine/src/parser.rs:744` isimli argüman tespitinde `!matches!(self.toks.get(self.pos + 2), Some(Tok::Op(_)))` kullandığından `stop=-10` veya `stop=(a+b)` gibi geçerli ifadeler sözdizimi hatasına düşer.

**F-14 (P1 — 1x Short pozisyonlar likit olmuyor):** `dca_server/src/engine.rs:904` ve `dca_strategy/src/backtest.rs:900` `leverage <= 1` olduğunda likidasyon denetimini tamamen atlar. 1x **Long** pozisyonun teorik likidasyonu ~0'dır ancak 1x **Short** pozisyon fiyat ~2×'e çıktığında tüm teminatını kaybeder. Paper ve backtest ortamlarında 1x Short gerçekçi olmayan şekilde hayatta kalır.

**F-15 (P1 — LIVE `ADD_FUNDS`, `STOP` ve `CLOSE_ALL` restart uyumsuzluğu):** `dca_server/src/main.rs:3442` LIVE `ADD_FUNDS` için `{bot_id}-MANUAL-{ts}` kimliği üretir; `restored_order_semantics` (`main.rs:1566`) `-MANUAL-` içeren kimlikleri `OrderKind::Reduce` sayar. Ayrıca `ADD_FUNDS` `live_open_orders` kaydını ve runtime durumunu kalıcılaştırmaz, `MANUAL_ADD` rolü TP/SL yeniden hesabını tetiklemez. Grid `CLOSE_ALL` (`main.rs:3763`) `-closeall-` önekiyle restart'ta tanınmaz. `STOP` aksiyonu açık borsa emirlerini iptal etmez; `restore_bots` yalnız `RUNNING|PAUSED|FROZEN` yüklediği için durdurulan botların borsadaki emirleri sahipsiz kalır.

**F-16 (P1 — Kill-switch hedge ana bacak iptal öneki):** `dca_server/src/engine.rs:1586-1588` `main_safety_prefix = format!("{}-SAFETY-", rt.bot_id)` kullanır. `HedgeEngine` ana bacak güvenlik emirleri `{bot_id}-main-SAFETY-` önekine sahip olduğu için kill-switch iptallerinden sonra `note_all_safety_cancelled_leg(false)` çağrılmaz ve motor hâlâ borsada güvenlik emri olduğunu sanır.

**F-17 (P1 — `note_safety_order_unplaced` yanlış imleç geri sarma):** `dca_strategy/src/dca.rs:699-704` hangi güvenlik seviyesinin borsada reddedildiğini izlemeden `next_level_to_place = next_level_to_place.saturating_sub(1)` yapar. Birden çok güvenlik emri açıkken ilk kademe başarısız olursa son kademe geri sarılıp çift yerleştirilir.

**F-18 (P1 — `stop_loss_pct == 1.0` SL'siz deal açılışı):** `dca_strategy/src/dca.rs:442-449` `0 < SL <= 1` aralığına izin verirken `compute_sl_for` Long için `>= 1.0` değerini reddedip `None` döndürür. Sonuç olarak kullanıcı %100 SL girdiğinde deal sessizce SL olmadan açılır.

**F-19 (P1 — `InfinityGrid` emir seli ve `apply_trail_shift` sınır eksikliği):** `dca_strategy/src/grid.rs:398` `InfinityGrid` modunda bekleyen `INF` satış emri varken bile her barda yeni `PlaceMarket` satışı üretir; `INF` emirleri `order_level` içinde izlenmediğinden `on_fill` kâr/deal saymaz; ayrıca `base_value` tek seviye notional'ına eşitlendiği için birden çok seviye dolduğunda pozisyonun büyük kısmı anında satılır. `apply_trail_shift` (`grid.rs:441`) aşağı kaydırmada `> 0` denetimi yapmaz ve `bootstrap` (`grid.rs:366`) `qty.is_zero()` ile negatif miktarı reddetmez. Ayrıca `flush_pending_closers` için retry sınırı yoktur ve `order_level`/`placed_ids` dolan kayıtları budamaz.

**F-20 (P1 — Hedge ölçekleme ve deadlock):** `dca_strategy/src/hedge.rs:73-75` `HedgeDual` ve `HedgeProtective` için `base_order_size` değerini `rho` ile çarparken `safety_order_size` değerini ölçeklemez; hedge bacağı beklenen oranın çok üstünde büyüyebilir. `cooldown_bars == 0` olduğunda `rearm_completed_close` (`hedge.rs:228`) ana bacak kapanıp bir sonraki barda yeni deal açarken hedge bacağı hâlâ `Closing` fazındaysa kilitlenmeye yol açar. Ayrıca `leg_info` (`hedge.rs:365`) brüt PnL basarken `combined_pnl` net PnL kullanır.

**F-21 (P1 — Global `fills` budaması ve fail-open `fill_exists`):** `dca_server/src/engine.rs:2453` tüm botlarda en yeni 50.000 satır dışındaki `fills` kayıtlarını siler. Uzun süredir açık emri olan bir botun eski dolum anahtarı silinirse yeniden uzlaştırmada aynı fill ikinci kez işlenebilir. `fill_exists` (`engine.rs:2462-2470`) DB hatasında `unwrap_or(0)` ile `false` döndürerek fail-open davranır; `persist_fill` yazma hatası `engine.rs:1336` satırında `let _ = ...` ile yutulur.

**F-22 (P1 — `deals.rs` sorgu ve hata yutma kusurları):** `dca_server/src/deals.rs:220-221` kayıtlı `net_pnl` kolonunu seçmeyip `gross - fees - funding` işlemini `f64` ile yeniden hesaplar (başabaş işlemlerde WIN/LOSS çevrilmesi riski). `events` yedeği (`deals.rs:189`) `LIMIT` içermez ve `'%deal closed%'` geçen herhangi bir olay metnini sahte 0-PnL LOSS olarak sayabilir. `if let Ok(mut d_stmt)` DB/şema hatalarını sessizce yutar; `daily_pnl` `cutoff_ts` (`deals.rs:630`) çubuklarda dışlanan kısmi günü dahil ederek PF ile toplamı ayrıştırır.

**F-23 (P1 — `calc_grid` DoS ve ücret kırıcı uyumsuzluğu):** `dca_server/src/routes_calc.rs:184` `req.levels` için üst sınır koymadan `geometric_mesh` (`dca_math/src/m15_m20.rs:28,60,80`) çağırır; büyük `levels` değeri `BigInt::pow` ve `integer_nth_root` üzerinden tek istekle yüksek CPU/RAM tüketimine yol açar. Ayrıca satır 187 `fee_breaker_min_step(&maker, &maker)` kullanırken `GridEngine::new` asimetrik `(&maker, &taker)` denetler. `calc_dca` da negatif kaldıraca izin verir.

**F-24 (P1 — Makro takvim süresinin dolması):** `dca_math/src/macro_calendar.rs:19-28` FOMC (son: 2026-12-09) ve CPI (son: 2026-12-10) tarihlerini sabit dizi olarak içerir. Bugün 30 Aralık 2026 olduğuna göre takvimde ileri tarihli hiçbir olay kalmamıştır ve yaklaşık 10 gün sonra `is_stale()` (`macro_calendar.rs:96`) sürekli `true` dönecektir. 2027'nin tamamında FOMC/CPI kara pencere koruması (Gate 7) fiilen kapalı olacaktır.

**F-25 (P1 — `list_keys` DB kilidi altında Argon2id + `.unwrap()`):** `dca_server/src/main.rs:7105-7133` `app.db.conn` kilidini tutarken her anahtar için `app.vault.decrypt` (Argon2id, anahtar başına ~50ms) çalıştırır ve `stmt.query_map(...).unwrap()` kullanır. Çok sayıda anahtar tüm API/motor DB erişimini bloke eder; beklenmedik satır/sorgu hatası tüm HTTP worker görevini panikletir.

**F-26 (P1 — `ai.rs` UTF-8 panik):** `dca_server/src/ai.rs:745` `ctx_s.truncate(9000)` çağrısını bayt sınırını kontrol etmeden yapar. Türkçe karakterler (`ş, ğ, ı, ü, ö, ç`) 2 bayt olduğu için 9000. bayt karakter ortasına denk geldiğinde AI teşhis isteği panikler.

**F-27 (P1 — `hedge-tab.tsx` rasyonel stringleri `Number()` ile okuyor):** `src/components/terminal/studio/hedge-tab.tsx:40,99-102,117-120` motordan `"n/d"` kesir stringi olarak gelen `realized_gross`, `unrealized_gross`, `combined_pnl`, `combined_target`, `drawdown_from_peak` alanlarını `fracToNum()` yerine `Number()` ile çevirir. `Number("12345/100")` `NaN` üretir ve `|| 0` ile sessizce `$0.00` gösterilir. Operatör canlı hedge zararını sıfır olarak görebilir.

**F-28 (P1 — `summarize_from_cache` yanlış exposure sınıflaması):** `dca_server/src/main.rs:2046` `k.contains("SHORT") || k.contains("HEDGE")` ile hedge botların ana **LONG** bacağını `shortExposure` içine atar ve hedge bacağının gerçekleşen kârını dışlar. Satır 2096 `"engineUptimeS": 0` sabit döndürür; buna bağlı kokpit özetleri yanıltıcıdır.

**F-29 (P2 — Büyük rasyonel string taşması):** `src/lib/format.ts:15` (`Number(parts[0]) / Number(parts[1])`) ve `dca_server/src/main.rs:1911` (`equity_curve`) 1024-bitten büyük pay/paydalı rasyonelleri `Infinity / Infinity = NaN` olarak kaybeder; arayüzde `"—"` veya grafikte `null` oluşur. `equity_curve` ayrıca farklı bar aralıklarındaki botları tam `ts` eşitliğiyle grupladığı için testere dişi düşüş/sıçramalar üretebilir.

**F-30 (P2 — `create_bot` ve `delete_bot` tutarsızlıkları):** `dca_server/src/main.rs:2532` M03 stres kontrolünde kullanılabilir teminatı `start_cash * leverage` olarak hesaplayıp vadeli teminatı kaldıraç katı (50×'e kadar) şişirir; ayrıca `create_runtime` DB `INSERT` öncesinde çağrıldığı için DB hatasında bellekte yetim runtime kalır. `delete_bot` satır 3334'te mevcut olmayan `runtime_state` tablosundan silme yapar; `patch_bot` Dca TP/SL güncellemesi sonrası `save_runtime_state` çağırmaz ve `webhook_secret` rotasyonu Grid/Hedge'de sessizce `ok: true` döner.

**F-31 (P2 — Backtest/parity boşlukları):** `dca_strategy/src/backtest.rs:461` funding'i `Hedge` ana bacağına değil yalnız `Dca`'ya uygular; satır 521 `daily_dd_breaker` yalnız `stepper.equity` (ana bacak) ölçer; satır 868 `profit_factor: "n/a"` sabittir. `dca_server/src/main.rs:4682` `parity` uç noktası botun venue'sü yerine sabit `app.bybit` kullanır ve `run_backtest`'i async tokio iş parçacığında (`spawn_blocking` olmadan) koşturma riski taşır.

**F-32 (P2 — `backtest_cert` ve `routes_backtest` eksik sınırlar):** `dca_server/src/main.rs:4317` `max_safety_orders <= 100`, `grid_levels <= 500` ve `validate_pine()` doğrulamalarını atlar (`certify.rs` `mc_runs` değerini `[50, 500]` arasında kırpar; bu kısım güvenlidir). `dca_server/src/routes_backtest.rs:220` seans tipini `Crypto24_7` olarak sabitler; ABD hisse/emtia seans kuralları backtest'te uygulanmaz.

**F-33 (P2 — `dca_signals` `O(N²)` klonlama ve `NaN` geçişi):** `dca_signals/src/engine.rs:259` `self.cached.get(&key)` her değerlendirmede tüm `Vec<f64>` vektörünü klonlar. Satır 445'te `sd <= 0.0 || sd > 10.0` kontrolü `NaN` değerini geçirir (`NaN` ile karşılaştırmalar `false` döner).

**F-34 (P2 — Ölü/bayat telemetri ve sabit venue):** `dca_server/src/forensics.rs:184` artık yazılmayan `gate='TICK'` kaydını sorguladığı için `symbol`/`kind` hep `null` döner. `dca_server/src/memory.rs:83-85` `"n/d"` stringlerini `parse::<f64>()` ile kaybeder ve `deals` tablosunun yazılmadığına dair eski not taşır. `dca_server/src/dryrun.rs:135` `category = "spot"` sabitler; `dca_server/src/indicators.rs:187` sabit `"BYBIT"` notu döner.

**F-35 (P2 — Telegram Markdown ve SSE sırası):** `dca_server/src/main.rs:1149` olay verilerini kaçışsız Telegram `"Markdown"` içine yerleştirir; `_`, `*`, `` ` `` veya `[` içeren mesajlar uyarı gönderimini kırar. Satır 7296'da `futures_util::stream::select(replay_stream, stream)` DB `events.id` ile sentetik sayaçları karıştırır. `prometheus_metrics` ayrıca `PAUSED`/`FROZEN` botları `status="STOPPED"` altında gruplar.

**F-36 (P2 — Dağıtım ve env hijyeni):** `docker-compose.yml:40` (kendi yorumuyla çelişerek) `DCA_TRUSTED_CLIENT_IP_HEADER` değerini varsayılan `cf-connecting-ip` bırakır; Cloudflare Tunnel dışındaki bir kurulumda saldırgan bu başlığı taklit edip login hız sınırını (5 deneme) aşabilir. `.env.example:59` motorda hiç okunmayan `DCA_PORTFOLIO_MAX_DAILY_LOSS_PCT` değişkenini aktif kapı gibi listeler. `.dockerignore`, `.audit-runtime/`, `backups/`, `*.sqlite3*` ve `*.pem` kalıplarını dışlamaz.

**F-37 (P2 — Vault anahtar gücü ve WAL dosya izinleri):** `dca_server/src/store.rs:308` (`Vault::new`) boş olmayan her kısa `DCA_VAULT_KEY` değerini kabul eder. `secure_database_file` (`store.rs:266`) Unix'te yalnız ana `.sqlite3` dosyasını `0o600` yapar; hassas veriyi geçici tutan `-wal` ve `-shm` dosyalarına aynı izni uygulamaz.

**F-38 (P2 — Next.js yarış durumları ve SSE kopma kurtarma):** `src/hooks/engine-stream.ts` içinde `usePoll` tek `busy.current` referansını `path` değişimleri arasında paylaşır ve `AbortController` kullanmaz. `src/components/terminal/closed-deals.tsx:85` ve `daily-pnl-chart.tsx:41` hızlı filtre/arama değişiminde eski yanıtın yeniyi ezmesine açıktır. `src/app/api/stream/route.ts` istemcinin `Last-Event-ID` başlığını Rust motoruna iletmediği için bağlantı kopuşu sonrası replay çalışmaz.

**F-39 (P2 — React bağımlılıkları, `bot.venue` ve ham `fetch`):** `src/components/terminal/studio.tsx:366` efekt yorumunun aksine `bot?.ladder` (her 5 sn poll'da yeni dizi) yüzünden her poll'da `markets+calc` ateşler ve `bot?.config` bağımlılığını eksiktir; satır 336 `apiMarkets` çağrısı `bot.venue` iletmez. `config-tab.tsx:54-68` `bot.config.deviation_pct` kaynağını unutur ve `Number(tp)/100` float aritmetiği kullanır. `tv-chart.tsx:307,352,395` `venue` geçmez, marker'ları artan zaman sırasına dizmez ve `compact` değişince plot çizgilerini yeniden bağlamaz. `settings.tsx:130,140` `engineFetch` yerine ham `fetch` kullanır.

**F-40 (P2 — Risk uyarı eşiği, adli tıp filtresi ve bilimsel gösterim):** `src/lib/risk-warnings.ts:89` devre kesici kontrolünü `=== "0"` olarak yaptığı için `"0.0"` veya `""` değerlerini yakalamaz. `src/components/terminal/forensics.tsx:34` tüm filonun son 50 izini çekip istemcide süzer; yoğun bir bot diğerlerinin izlerini tamamen gizler. `src/components/terminal/wizard.tsx:440-443` venue `tick_size`/`step_size` değerlerini `String(fracToNum(...))` üzerinden geçirir; küçük adımlar `"1e-8"` formuna dönebilir.

**F-41 (P2 — Devre dışı bırakılmış güvenlik/lint kapıları):** `eslint.config.mjs` `react-hooks/exhaustive-deps`, `no-undef`, `no-unreachable`, `no-redeclare`, `no-empty`, `@typescript-eslint/no-explicit-any` dâhil neredeyse tüm kuralları `"off"` yapar; dolayısıyla CI lint adımı gerçek hataları yakalamaz. `next.config.ts:14` `reactStrictMode: false` ve satır 29 düz HTTP üretimde de `HSTS ... preload` gönderir (`turbopackFileSystemCacheForDev: true` `--webpack` ile gereksizdir). `tsconfig.json:12` `strict: true` yanında `noImplicitAny: false` kullanır. `.github/workflows/ci.yml:59` `clippy` adımını `continue-on-error: true` bırakır.

**F-42 (P2 — `SHÜPHE`: Rasyonel payda büyümesi):** `dca_math/src/m04.rs` tam rasyonel WAC hesabı yapar; çok sayıda aralarında asal kısmi dolum sonrasında payda `MAX_BITS = 4096` (`fraction.rs:16`) sınırını zorlayabilir. `from_decimal_str` (`fraction.rs:100,172`) `MAX_PARSE_CHARS = 8192` içinde `10^frac_len` hesaplar. Bu durum statik olarak görülmüş ancak runtime stres testi çalıştırılmadığı için **ŞÜPHE** olarak işaretlenmiştir.

**F-43 (P3 — Kullanılmayan bağımlılıklar ve depo hijyeni):** `package.json` içinde `src/`, `tests/`, `scripts/` genelinde import edilmeyen 14 bağımlılık saptandı: `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `@hookform/resolvers`, `@tanstack/react-query`, `@tanstack/react-table`, `date-fns`, `next-intl`, `react-markdown`, `sharp` (Next.js opsiyonel optimize edici), `tailwindcss-animate` (Tailwind v4'te `tw-animate-css` var), `uuid`, `z-ai-web-dev-sdk` (şablon kalıntısı) ve `zod`. Kökte hem eski `bun.lock` (21.10.2026) hem güncel `package-lock.json` (24.12.2026), ayrıca `dev-3005.log` (950 KB), `dev.log` ve `nextdev3100.log` (460 KB) durmaktadır. `package.json` adı hâlâ şablon değeri `"nextjs_tailwind_shadcn_ts"`'dir.

**F-44 (P3 — Yanıltıcı belgeler ve gevşek testler):** `README.md` hâlâ `296 birim test` (satır 99/125), `Gateway (XTransformPort=3002)` (satır 66), `5-Adım` sihirbaz (satır 171), `anahtarsız /api/stream` (satır 184; kodda `main.rs:668-686` Bearer doğrulamalıdır) ve `"target_profit_pct": "1"` (%100! — satır 44) örnekleri taşır. `src/lib/bot-defaults.ts:183` yorumu `Supertrend` yok der (oysa `dca_pine` destekler). `mini-services/dca-core/crates/dca_strategy/tests/finance_math_verification.rs` içindeki `gap_batch` testi `+2..+3` aralığına izin vererek off-by-one gizler ve `geometric_mesh_tick_collision` testi `!dup` durumunda sessizce `return` eder.

> **Önemli pozitif doğrulamalar (yanlış pozitifleri elemek için):**  
> - `dca_exchange/src/lib.rs:164` (`check_mainnet_opt_in`): `DCA_ALLOW_MAINNET=1` olmadan fail-closed çalışır.  
> - `dca_server/src/main.rs:668-686`: `/api/stream` **Bearer doğrulamalıdır** ve 128 eşzamanlı akış sınırına sahiptir.  
> - `dca_server/src/main.rs:6235` (`news_safe_url`): haber linkleri sunucu tarafında şema filtresinden geçer (`news-pulse.tsx:157` ayrıca `rel="noopener noreferrer"` taşır).  
> - `src/components/ui/chart.tsx:86`: `dangerouslySetInnerHTML` açık XSS regex filtresiyle (`safeId`/`safeKey`/`safeColor`) korunmuştur.  
> - `dca_exchange/src/okx.rs:1202` (`resolve_okx_pos_side`): `position_idx` bazlı eşleme doğru; `okx.rs:826` (`reduceOnly: true`) OKX v5 `long_short_mode` belgelerine göre geçerlidir.  
> - `dca_strategy/src/certify.rs:284`: `mc_runs` `[50, 500]` arasında kırpılmaktadır (sınırsız değildir).

---

## 3. Doğrulama matrisi

| Yöntem / Araç | Komut / Kapsam | Sonuç |
|---|---|---|
| Çalıştırılan (salt okunur) | `Get-ChildItem` depo, `src/`, `crates/`, `scripts/`, `tests/`, `docs/` taraması | Başarılı; `.local-runtime` ACL (`PermissionDenied`) nedeniyle okunamadı |
| Çalıştırılan (salt okunur) | `git -c safe.directory=D:/project/yeni-dca-bot status --short` ve `log -n 10 --oneline` | Başarılı; `HEAD = 31efe27`, 50+ değiştirilmiş dosya + izlenmeyen dosyalar (`rust-toolchain.toml`, `docs/*2026-12-24*`, `tests/ui/`, `.impeccable/`) |
| Çalıştırılan (salt okunur) | PowerShell `Select-String`: XSS/env taraması (`src/`), `useEffect`/`AbortController`/`href=` taraması, kullanılmayan `package.json` bağımlılık taraması | Başarılı; 14 kullanılmayan paket, `dangerouslySetInnerHTML` yalnızca `ui/chart.tsx:86` içinde |
| Çalıştırılan (salt okunur) | PowerShell test-dışı Rust panik primitifleri taraması (`unwrap`/`expect`/`panic!`/`todo!`/`unimplemented!`) | 73 eşleşme (`main.rs:7133`, `dca_math/src/m04.rs:76`, `dca_pine/src/eval.rs:1611`, `engine.rs:63` vb.) |
| Çalıştırılan (salt okunur) | PowerShell env değişken kullanım taraması (`crates/`) | `DCA_PORTFOLIO_MAX_DAILY_LOSS_PCT` hiçbir `.rs` dosyasında yok; `DCA_PORTFOLIO_MAX_NOTIONAL_PCT` yalnız `engine.rs` ve `fleet.rs` içinde okunuyor |
| Dış resmi belge doğrulaması | `search_web`: OKX v5 (`fee` vs `accFillFee`, `reduceOnly`, `set-leverage` `posSide`) ve Bybit v5 (`/v5/execution/list` `feeCurrency`) | F-05, F-06, F-07 doğrulandı; `okx.rs:826` (`reduceOnly`) yanlış pozitif olarak elendi |
| Yalnız okunarak denetlenen | `dca_math`, `dca_kernel`, `dca_risk`, `dca_strategy`, `dca_exchange`, `dca_pine`, `dca_signals`, `dca_server` (20 dosya), `src/proxy.ts`, `src/lib/*`, `src/hooks/*`, `src/app/api/*`, ana `src/components/terminal/*.tsx` dosyaları, `Dockerfile`, `docker-compose.yml`, `scripts/*`, `.github/workflows/ci.yml`, `package.json`, `next.config.ts`, `eslint.config.mjs`, `tsconfig.json`, `playwright.config.mjs`, `Caddyfile`, `.env.example`, `.gitignore`, `.dockerignore`, `README.md` | Statik inceleme tamamlandı |
| Doğrulanamayan / Neden | `cargo test --workspace`, `cargo audit`, `npm audit`, `tsc`, `eslint`, Playwright E2E, canlı Demo/Testnet borsa emir testleri | Talimat gereği hostta `cargo`/`rustc` yok, yazma/kurulum/build yasak, ağdaki özel borsa anahtarlarıyla işlem yapılmadı; test sonuçları yalnız `docs/KAPSAMLI_DENETIM_TEKRAR_2026-12-24.md` beyanıyla kıyaslandı. `.local-runtime/` dizini ACL nedeniyle okunamadı. |

---

## 4. Önceki raporların durumu

| Önceki Rapor & İddia | Mevcut Kodda Durum | Not |
|---|---|---|
| **2026-11-11 Arena** — 1.1 TP/manuel kapanışta SAFETY iptal edilmiyor | **KAPANDI / KISMEN AÇIK** | `dca.rs` wildcard iptali eklendi; ancak **F-16** (`engine.rs:1586`) Hedge ana bacak `-main-SAFETY-` önekini kill-switch'te hâlâ kaçırıyor |
| **2026-11-11 Arena** — 1.2 OKX `posSide` yanlış yönde | **DOĞRULANDI / DÜZELTİLDİ** | `okx.rs:1202` `resolve_okx_pos_side` `position_idx` bazlı çalışıyor |
| **2026-11-11 Arena** — 1.3 `DCA_BYBIT_TESTNET=1` OKX'i açıyor | **DÜZELTİLDİ** | `DCA_OKX_DEMO` ayrıldı, `check_mainnet_opt_in` (`dca_exchange/src/lib.rs:164`) fail-closed |
| **2026-11-11 Arena** — 1.4 4h look-ahead & 1.6 LIQ çift sayım & 1.7 net TP giriş ücreti | **DÜZELTİLDİ (kernel hariç)** | `audit_reproductions.rs` testleri eklendi; ancak `dca_kernel/src/lib.rs:840-856` `realized_fees` giriş ücretini hâlâ dışlıyor (**F-11**) |
| **2026-11-11 Arena** — 1.5 Hedge `start_cash` çift sayımı | **KISMEN DÜZELTİLDİ** | `backtest.rs:612` ve `fleet.rs:469` `hs.start_cash` düşüyor; ancak `hedge.rs:291` `deal_seq=1` (**F-03**), `engine.rs:857` likidasyon (**F-01**), `hedge.rs:73-75` safety ölçeği (**F-20**) ve `backtest.rs:461` funding (**F-31**) açık |
| **2026-11-11 Arena** — 2.0 `Fraction::Display` ↔ `from_decimal_str` uyumsuzluğu | **DÜZELTİLDİ** | `audit_reproductions.rs` testi `from_decimal_str("1/2")` kabul ediyor |
| **2026-11-11 Arena** — 4.0 `docker-compose.yml` sabit anahtar / auth kapalı | **DÜZELTİLDİ** | `dcabot-secrets` volume ve `DCA_REQUIRE_AUTH=1` eklendi; ancak `DCA_TRUSTED_CLIENT_IP_HEADER` hâlâ `cf-connecting-ip` varsayılanlı (**F-36**) |
| **2026-11-22 Denetim** — SEC-01/SEC-02/MATH-01/DEP-01/FIN-01..05 | **DÜZELTİLDİ** | `next: 16.4.5`, sabit sır kaldırıldı, rate limit peer IP kullanıyor |
| **2026-11-22 Denetim** — `engine.rs` `live_fill_sweep` kilit tutuyor | **AÇIK KALDI (DOĞRULANDI)** | Ağ çağrısı sırasında runtime kilidi mimarisi hâlâ tam ayrıştırılmamış; yavaş borsa diğer botları etkileyebilir |
| **2026-11-22 Denetim** — 23 `react-hooks/set-state-in-effect` hatası & gevşek CSP | **GİZLENDİ / DEĞİŞTİ** | `eslint.config.mjs` neredeyse tüm kuralları kapattığı için lint artık bu ihlalleri yakalamıyor (**F-41**) |
| **2026-12-24 Denetim + Tekrar** — "Doğrulanmış P0 çalışma zamanı hatası yok" | **ÇÜRÜTÜLDÜ** | **F-01, F-02, F-03** (P0) ile **F-04..F-28** (P1) bu raporda doğrudan kaynak kod satırlarıyla doğrulandı; 2026-12-24 turu ağırlıkla bağımlılık CVE, webhook query, Playwright layout ve SSE PING konularına odaklanmış |
| **2026-12-24 Tekrar** — SEC-01..04 (`serde_json 1.0.157`, `rusqlite 0.41`, `lettre 0.11.26`, `npm audit 0`) | **KODDA DOĞRULANDI (`Cargo.toml`/`package.json`)** | `Cargo.toml:33,47` yükseltmeleri mevcut; ancak `cargo audit`/`npm audit` bu salt okunur denetimde yeniden koşulmadı |
| **2026-12-24 Tekrar** — QA-01 Playwright 52/52 & QA-02 lint | **ÇÜRÜTÜLDÜ / EKSİK** | `npm run lint` yeşil olsa da `eslint.config.mjs` neredeyse tüm kuralları kapattığı için kalite kapısı işlevsiz (**F-41**) |

---

## 5. Yol haritası

### Faz 1 — P0 para/muhasebe/emir güvenliği (Efor: L)
- **Hedef:** Çift emir, yanlış bacak likidasyonu ve sessiz deal kaybını tamamen ortadan kaldırmak.
- **İşler:**
  - `dca_kernel/src/lib.rs`, `dca_server/src/engine.rs`: `force_close` ve `on_fill` çağrılarını açık bacak (`Main`/`Hedge`) kimliğiyle yönlendir (**F-01**).
  - `dca_strategy/src/dca.rs`, `dca_strategy/src/grid.rs`: `apply_fill` dönüş değerini (`Ok(true)`/`Ok(false)`/`Err`) zorunlu kontrol et; kısmi BASE ve kısmi `GRID_CLOSE` mantığını düzelt (**F-02**).
  - `dca_strategy/src/hedge.rs`, `dca_server/src/engine.rs`, `dca_server/src/store.rs`: Monotonik hedge `deal_seq` + `deals` şema migrasyonu (`leg` kolonu ve `UNIQUE(bot_id, leg, deal_no)`) (**F-03**).
  - `dca_server/src/engine.rs`: Global 50k `fills` silmesini açık emir/deal sahibi olmayan kayıtlarla sınırla; `fill_exists` fail-closed yap ve `persist_fill` hatasını yutma (**F-21**).
- **Kabul kriteri:** Her P0 için negatif regresyon testi (`cargo test --workspace --locked`) yeşil; hedge likidasyonunda main bacak değişmez, duplicate `fill_key` sıfır ek etki üretir, 2+ hedge spawn farklı `orderLinkId` ve benzersiz `deals` satırı yazar.
- **Bağımlılık:** Yok (ilk yapılacak).

### Faz 2 — Borsa adaptörleri, fail-closed kapılar ve risk çekirdeği (Efor: L)
- **Hedef:** Bybit/OKX canlı emir ve izin kapılarını resmi v5 belgeleriyle %100 uyumlu kılmak.
- **İşler:**
  - `dca_server/src/main.rs`: Selfcheck #22 OKX `can_withdraw`/`read_only`/`hard_fail` denetimi; #2 gerçek durum kontrolü (**F-04**).
  - `dca_exchange/src/bybit.rs`: `feeCurrency` bazlı spot ücret çevirimi; `wallet()` coin/UTA ayrımı (**F-05, F-10**).
  - `dca_exchange/src/okx.rs`: `fee`/`feeCcy` + `/api/v5/trade/fills` `executions()`; `set-leverage` `posSide`; yapısal hata enum'u (**F-06, F-07, F-08**).
  - `dca_exchange/src/lib.rs`: Joker IP (`*`, `0.0.0.0/0`, `::/0`) reddi (**F-09**).
  - `dca_server/src/main.rs`, `dca_server/src/engine.rs`: LIVE `ADD_FUNDS` (`-MANUALADD-`, `upsert_live_order`, `save_runtime_state`, TP yenileme), `STOP` açık emir iptali, `-closeall-` restart tanıma, kill-switch `-main-SAFETY-` öneki (**F-15, F-16**).
  - `dca_math/src/macro_calendar.rs`: 2027 FOMC/CPI takvimi + stale politikası (**F-24**).
- **Kabul kriteri:** Demo/Testnet entegrasyon testlerinde OKX kaldıraç/ücret/fill uzlaştırması, Bybit spot quote/base fee testi, joker IP reddi ve timeout sonrası tek emir garantisi geçer.
- **Bağımlılık:** Faz 1.

### Faz 3 — Finans matematiği, Pine ve strateji doğruluğu (Efor: M)
- **Hedef:** Kernel, Pine, Grid, Hedge ve backtest metriklerinin birbirleriyle ve gerçek borsa kurallarıyla tutarlı olması.
- **İşler:**
  - `dca_kernel/src/lib.rs`: `realized_fees` giriş ücretini içerecek şekilde equity ile mutabık kıl (**F-11**).
  - `dca_pine/src/eval.rs`, `dca_pine/src/parser.rs`: `ema_of` kalıcı durumlu düzeltme, `ta.stoch` argümanları, isimli argümanda `-`/`(` desteği (**F-12, F-13**).
  - `dca_server/src/engine.rs`, `dca_strategy/src/backtest.rs`: 1x Short likidasyonu, Hedge ana bacak funding, birleşik `daily_dd_breaker`, gerçek `profit_factor` (**F-14, F-31**).
  - `dca_strategy/src/dca.rs`, `grid.rs`, `hedge.rs`: `note_safety_order_unplaced(level)`, `stop_loss_pct < 1.0`, `InfinityGrid` emir kilidi ve `apply_trail_shift` pozitiflik, Hedge `safety_order_size * rho` ve `cooldown_bars=0` kilit çözümü (**F-17..F-20**).
  - `dca_server/src/deals.rs`, `main.rs`, `routes_calc.rs`, `routes_backtest.rs`: Kayıtlı `net_pnl`, `LIMIT`'li `events`, `req.levels` sınırı ve asimetrik fee-breaker, `HEDGE` exposure ve `engineUptimeS`, `backtest_cert` sınırları, `parity` venue seçimi, `Crypto24_7` kaldırma (**F-22, F-23, F-28, F-30, F-32**).
- **Kabul kriteri:** `realized_net == equity_delta` muhasebe değişmezi DCA/Grid/Hedge için 0 sapmayla geçer; Pine EMA TradingView referans vektörüyle eşleşir; 500+ kısmi dolumda `MAX_BITS` testi (**F-42**) geçer.
- **Bağımlılık:** Faz 1.

### Faz 4 — Kararlılık, güvenlik sıkılaştırma ve Next.js düzeltmeleri (Efor: M)
- **Hedef:** Panik/DoS risklerini ve arayüz veri/yarış hatalarını kapatmak.
- **İşler:**
  - `dca_server/src/main.rs`, `ai.rs`, `store.rs`: `list_keys` kilitsiz + `spawn_blocking` + `.unwrap()` kaldırma; `ai.rs:745` UTF-8 güvenli kesme; `Vault::new` min entropi + `-wal`/`-shm` `0o600`; Telegram kaçışı; `stream::select` replay sırası; `dca_signals/src/engine.rs` `&[f64]` + `is_finite()` (**F-25, F-26, F-33, F-35, F-37**).
  - `src/components/terminal/studio/hedge-tab.tsx`, `src/lib/format.ts`: `fracToNum()` ve >1024-bit güvenli gösterim (**F-27, F-29**).
  - `src/hooks/engine-stream.ts`, `src/app/api/stream/route.ts`, `closed-deals.tsx`, `daily-pnl-chart.tsx`, `studio.tsx`, `config-tab.tsx`, `tv-chart.tsx`, `settings.tsx`, `forensics.tsx`, `wizard.tsx`, `risk-warnings.ts`: `AbortController`, `Last-Event-ID`, `bot.venue`, marker sıralaması, `engineFetch`, `bot_id` iz filtresi (**F-38..F-40**).
  - `forensics.rs`, `memory.rs`, `dryrun.rs`, `indicators.rs` hizalaması (**F-34**).
- **Kabul kriteri:** Türkçe 10KB bağlamla AI teşhis paniklemez; 100 anahtarlı `list_keys` eşzamanlı API'yi dondurmaz; `hedge-tab` `"n/d"` kesirlerini `$0.00` yerine doğru basar; ağ kesintisi sonrası SSE replay çalışır.
- **Bağımlılık:** Faz 2–3.

### Faz 5 — CI kapıları, altyapı, bağımlılık ve belge hijyeni (Efor: S)
- **Hedef:** Regresyonların tekrar görünmez olmasını önlemek.
- **İşler:**
  - `docker-compose.yml`, `.env.example`, `.dockerignore`, `next.config.ts`, `eslint.config.mjs`, `tsconfig.json`, `.github/workflows/ci.yml`: `cf-connecting-ip` varsayılanını boşalt, `DCA_PORTFOLIO_MAX_DAILY_LOSS_PCT` kaldır, `.dockerignore` sıkılaştır, ESLint kurallarını ve `clippy` zorunluluğunu geri aç, `reactStrictMode: true` ve HSTS'yi TLS arkasına sınırla (**F-36, F-41**).
  - `package.json` 14 ölü paketi, `bun.lock` dosyasını ve kök `dev*.log` dosyalarını temizle; `README.md`, `bot-defaults.ts` ve gevşek testleri güncelle (**F-43, F-44**).
  - `git status` içindeki tüm değişiklikleri küçük, incelenebilir commit'lere ayır ve `docker build` + çalışan imaj eşleşmesini doğrula.
- **Kabul kriteri:** Temiz çalışma ağacı, tek kilit dosyası (`package-lock.json`), `eslint` + `clippy` + `tsc` + `cargo test` + `test:unit` + `test:e2e` + `docker build` CI'da zorunlu yeşil.
- **Bağımlılık:** Faz 4.

### LIVE (Gerçek Para) Öncesi ZORUNLU Maddeler
1. **F-01** (Hedge likidasyon yanlış bacak yönlendirmesi) — kapatılmalı ve test edilmeli.
2. **F-02** (`dca.rs` / `grid.rs` duplicate `fill_key` yok sayılması ve kısmi dolum yönetimi) — kapatılmalı.
3. **F-03** (Hedge `deal_seq=1` `orderLinkId` ve `deals` defteri çakışması) — kapatılmalı.
4. **F-04** (Selfcheck #22 OKX `can_withdraw`/`read_only`/`hard_fail`) — kapatılmalı.
5. **F-05, F-06, F-07, F-08, F-09, F-10** (Bybit `feeCurrency`/`wallet`, OKX `fee`/`set-leverage` `posSide`/hata sınıflandırma, joker IP reddi) — kapatılmalı.
6. **F-15, F-16** (LIVE `ADD_FUNDS` restart semantiği, `STOP` açık emir iptali, `-closeall-`, kill-switch `-main-SAFETY-` öneki) — kapatılmalı.
7. **F-21** (`fills` budaması ve fail-open `fill_exists` / yutulan `persist_fill`) — kapatılmalı.
8. **F-24** (2027 FOMC/CPI takvim güncellemesi ve bayatlıkta fail-closed davranış) — kapatılmalı.
9. **F-11, F-14, F-17, F-18, F-19, F-20** (Kernel `realized_fees`, 1x Short likidasyonu, safety imleci, SL=1.0, InfinityGrid emir seli, Hedge safety ölçekleme/deadlock) — kapatılmalı.
10. **F-25, F-26, F-27** (Sunucu panikleri ve hedge UI `$0.00` yanılgısı) — kapatılmalı.
11. **Gerçek Demo/Testnet kabul testi:** Bybit Demo, OKX Demo ve Binance Testnet üzerinde ayrı hesaplarla (timeout → `orderLinkId` sorgusu, kısmi dolum, cancel retry, fee/funding/bakiye uzlaştırması, yabancı pozisyon sahipliği, restart/restore ve kill-switch) kanıtlanmış uçtan uca parity raporu.

---

## 6. LIVE hazırlık kararı

**LIVE emir yolu şu an KESİNLİKLE AÇILMAMALIDIR.** Mevcut kodda gerçek para kaybına, çift emre, yanlış bacak likidasyonuna veya sessiz muhasebe/ücret bozulmasına yol açabilecek doğrulanmış P0 ve P1 kusurlar (`F-01`–`F-10`, `F-15`–`F-21`, `F-24`–`F-27`) açıktır ve `docs/` altındaki önceki raporlarda bu açıkların önemli bölümü yakalanmamıştır; ayrıca depo çalışma ağacı 50'den fazla commitlenmemiş değişiklik taşıdığı için üretim imajı ile kaynak kodu arasında tam izlenebilirlik yoktur. LIVE açılışı yalnızca yukarıdaki 11 zorunlu madde tamamlanıp temiz bir commit üzerinde CI kapıları (`cargo test`, `clippy`, `eslint`, `tsc`, `test:e2e`, `docker build`) yeşil olduktan sonra, önce her hedef borsanın kendi Demo/Testnet hesabında (timeout, kısmi dolum, iptal, restart, sahiplik, kill-switch ve komisyon/funding uzlaştırmasıyla) tam parity doğrulaması yapıldığında ve ilk etapta düşük notional + tek strateji + operatör gözetimi sınırlarıyla değerlendirilmelidir.

# DCABOT kapsamlı denetim ve geliştirme yol planı

**Denetim tarihi:** 24 Aralık 2026  
**Dal / HEAD:** `codex/apply-audit-2026-11-22` / `31efe27`  
**Kapsam:** Mevcut çalışma ağacı; Rust işlem motoru, borsa adaptörleri, matematik ve stratejiler, API/güvenlik, Next.js UI, testler, CI, Docker ve bağımlılıklar.

## Yönetici özeti

Daybreak bağlantısına gerek olmadan yerel kaynak kod, çalışma zamanı, testler ve bağımlılık kayıtları denetlendi. Kaynak kodda değişiklik yapılmadı. Çalışma ağacı denetim başında zaten kirliydi; mevcut kullanıcı değişiklikleri ve test çıktıları korunarak incelendi.

Uygulama yerelde çalışıyor: `http://127.0.0.1:3000/` ve `/api/health` `200` döndü. Motor `ok`, DB `ok`, 18 etkin bot ve son tick yaşı 9 saniye olarak raporlandı. Health yanıtında modlar ayrı gösteriliyor: `PAPER=INTERNAL_PAPER`, `BINANCE=BINANCE_TESTNET`, `BYBIT=BYBIT_DEMO`, `OKX=OKX_DEMO`.

Matematik/strateji ve API sözleşmesi testleri güçlü bir temel gösteriyor; ancak bu tek başına canlı emir güvenliği onayı değil. Önce çözülmesi gerekenler:

1. Üretimde kullanılan Rust paketlerinde güvenlik advisory’leri var; özellikle `serde_json` için derin JSON girdisiyle stack overflow bildirimi mevcut.
2. Webhook URL doğrulaması query parametreli geçerli hedefleri reddedip bildirim kanalını devre dışı bırakabiliyor.
3. UI yerleşim E2E testlerinin 16’sı test kodundaki kapsam hatası yüzünden ölçüm yapamıyor; E2E testleri CI’da da kapı değil.
4. Tam lint komutu üç test dosyasında hata veriyor; CI yalnızca `src` klasörünü lint ediyor.
5. Özel borsa hesabı üzerinde Demo/Testnet parity, emir belirsizliği ve pozisyon sahipliği kabul testleri bu denetimde çalıştırılmadı. Canlı moda geçiş bu testlerin tamamlanmasına bağlanmalı.

Bu kanıtlarda doğrulanmış P0 düzeyinde bir çalışma zamanı hatası saptanmadı. Bu, P1/P2 bulgularının kapanmış olduğu veya sistemin canlıya hazır olduğu anlamına gelmiyor.

Bu rapor **canlı moda çıkış onayı değildir**. Bulunan sorunları düzeltme ve canlı hazırlık için sıralı yol planı aşağıdadır.

## Denetim yaklaşımı ve sınırlar

- Mevcut dalın commit’i yanında tüm kirli çalışma ağacı ve ilgili yeni test dosyaları incelendi. Bu nedenle bulgular yalnızca HEAD commit’ine atfedilmemelidir.
- Yerel HTTP health, birim/sözleşme testleri, UI E2E, lint, TypeScript, Cargo test/clippy, npm audit, cargo audit ve tam Docker üretim imajı derlemesi kullanıldı.
- Testnet/demo API anahtarıyla özel hesap emirleri gönderilmedi. Gerçek para kullanan emir, iptal veya hesap değişikliği yapılmadı. Daybreak kullanılmadı.
- UI yerleşim testleri ölçüm aşamasına ulaşmadığı için mobil/masaüstü erişilebilirlik ve görsel kalite “geçti” sayılmıyor. Gerçek cihaz, ekran okuyucu, kontrast ve klavye turu yapılmadı.
- Güvenlik advisory’leri paket seviyesinde raporlandı. Özellikle `lettre` advisory’lerinin bazıları etkin olmayan FileTransport/wasm özelliklerini ilgilendiriyor olabilir; aşağıdaki çözüm feature erişimini ve kullanılan yolu doğrulamalı.
- Yönetilen derin güvenlik tarayıcısı bu ortamda çalıştırılamadı. Yerel kaynak incelemesi, `cargo audit`, `npm audit`, testler ve build doğrulamalarıyla devam edildi; bu rapor bağımsız penetrasyon testi iddiası taşımaz.

## Bulgular

### SEC-01 — Üretim JSON katmanında stack overflow advisory’si

**Öncelik: P1 — ağdan erişilebilen kurulumlarda ve LIVE öncesinde kapatılmalı.**

`Cargo.lock` içinde `serde_json 1.0.154` kilitli (`mini-services/dca-core/Cargo.lock:1583-1585`). Cargo audit `RUSTSEC-2026-0650` ile güvenilmeyen JSON ayrıştırmada stack overflow; ayrıca `RUSTSEC-2026-0649` ve `RUSTSEC-2026-0659` bildirdi. `serde_json`, `dca_server`/Axum istek gövdeleri ve `Value` işleme yollarında doğrudan kullanılıyor; örnekler `crates/dca_server/src/main.rs` ve `ai.rs` içinde.

**Eylem:** `serde_json` en az `1.0.157` sürümüne çıkarılmalı; `Cargo.lock` yenilenmeli. HTTP istek gövdeleri ve webhook gövdelerinde boyut/derinlik sınırları doğrulanmalı; derin JSON için hata ile kapanan regresyon testi eklenmeli. `cargo test`, `cargo audit` ve Docker derlemesi tekrar çalıştırılmalı.

Advisory’ler: [RUSTSEC-2026-0649](https://rustsec.org/advisories/RUSTSEC-2026-0649), [RUSTSEC-2026-0650](https://rustsec.org/advisories/RUSTSEC-2026-0650), [RUSTSEC-2026-0659](https://rustsec.org/advisories/RUSTSEC-2026-0659).

### SEC-02 — SQLite native kütüphanesi için orta seviye CVE

**Öncelik: P2 — veri bütünlüğü ve dağıtım öncesi ele alınmalı.**

`rusqlite 0.31` (`mini-services/dca-core/Cargo.toml:33`) üzerinden `libsqlite3-sys 0.28.0` kullanılıyor (`Cargo.lock:983-984`, `cargo tree -i libsqlite3-sys`). Cargo audit `RUSTSEC-2026-0459` / `CVE-2026-119375` bildirdi; advisory çözümü `libsqlite3-sys >=0.39.0`. Bu, `bundled` SQLite kullanan üretim motoru bağımlılığıdır.

**Eylem:** Uyumlu `rusqlite`/`libsqlite3-sys` yükseltmesi planlanmalı. Şema göçü, yedekten geri yükleme, DB açılışı ve emir/olay yazımı yükseltme öncesi-sonrası doğrulanmalı. Bu advisory tek başına uzaktan istismar edildiği anlamına gelmez; risk bozuk veya saldırganın kontrol ettiği DB girdisi/DB dosyası senaryosunda ayrıca değerlendirilmelidir.

Kaynak: [RUSTSEC-2026-0459](https://rustsec.org/advisories/RUSTSEC-2026-0459).

### SEC-03 — Rust bağımlılık ağacında ek açıklar ve bakım uyarıları

**Öncelik: P2; SMTP yapılandırılmışsa daha yüksek öncelikle ele alınmalı.**

`cargo audit --no-fetch` 245 crate içinde **16 advisory** ve **6 izinli uyarı** buldu:

| Paket / kilitli sürüm | Bildirim | Çözüm / erişim değerlendirmesi |
|---|---|---|
| `lettre 0.11.23` | 11 advisory: SMTP yanıt/envelope/header enjeksiyonu, adres yönlendirme hatası ve DoS; RUSTSEC-2026-0560..0565, 0665..0669 | En az `0.11.26`. Bağımlılık opsiyonel SMTP bildirim yolunda kullanılıyor (`Cargo.toml:47`, `main.rs:1173-1213`). Dosya taşıma ve wasm ile ilgili advisories etkin feature’larda bulunmayabilir; feature bazında doğrula. |
| `url 2.5.8` | RUSTSEC-2026-0592: iç içe `blob:` URL için `Url::origin()` stack overflow | En az `2.5.9`. Uygulama kodunda doğrudan `.origin()` çağrısı bulunmadı; reqwest/url transitif kullanımını yine de güncelle ve regresyon testi ekle. |
| `chrono 0.4.45`, `rustls-pemfile 2.2.0` | Bakımı bırakılmış paket uyarısı | Acil CVE olarak raporlanmadı; alternatif sürüm/paket planına ekle. |
| `pin-project-lite`, `serde`, `serde_core`, `serde_derive` | Kilitli sürümler yanked | Tek başına açık kanıtı değil; çözüm bağımlılık yükseltmesiyle lockfile’ı yenilemek. |

**Eylem:** En azından `lettre` ve `url` yamaları aynı bağımlılık güncelleme PR’ında yapılmalı; SMTP güvenlik testleri, `cargo test --workspace --locked`, `cargo audit` ve Docker imaj derlemesi zorunlu olmalı.

Advisory kaynakları: [RUSTSEC-2026-0560](https://rustsec.org/advisories/RUSTSEC-2026-0560), [RUSTSEC-2026-0561](https://rustsec.org/advisories/RUSTSEC-2026-0561), [RUSTSEC-2026-0562](https://rustsec.org/advisories/RUSTSEC-2026-0562), [RUSTSEC-2026-0563](https://rustsec.org/advisories/RUSTSEC-2026-0563), [RUSTSEC-2026-0564](https://rustsec.org/advisories/RUSTSEC-2026-0564), [RUSTSEC-2026-0565](https://rustsec.org/advisories/RUSTSEC-2026-0565), [RUSTSEC-2026-0665](https://rustsec.org/advisories/RUSTSEC-2026-0665), [RUSTSEC-2026-0666](https://rustsec.org/advisories/RUSTSEC-2026-0666), [RUSTSEC-2026-0667](https://rustsec.org/advisories/RUSTSEC-2026-0667), [RUSTSEC-2026-0668](https://rustsec.org/advisories/RUSTSEC-2026-0668), [RUSTSEC-2026-0669](https://rustsec.org/advisories/RUSTSEC-2026-0669), [RUSTSEC-2026-0592](https://rustsec.org/advisories/RUSTSEC-2026-0592).

### SEC-04 — npm audit’te üç açık; CI yalnızca yüksek-prod eşiğini tarıyor

**Öncelik: P2.**

Tam `npm audit` üç kayıt buldu:

- `cross-spawn 7.0.6`: **critical**, Windows’ta command/argument injection advisory’leri; ESLint altından gelen **dev** bağımlılığı.
- `minimatch 11.0.5`: **high**, regex/uzun pattern ve cache DoS advisory’leri; ESLint araç zincirinden gelen **dev** bağımlılığı.
- `semver 7.8.5`: **moderate**, ReDoS advisory’si; `sharp` üzerinden üretim dependency ağacında bulunuyor.

Bu bulguların hiçbiri tek başına uygulamanın uzaktan istismar edildiğini kanıtlamaz. Özellikle ilk ikisi uygulama runtime’ı değil, geliştirme/CI araç zinciri riskidir. Buna rağmen Windows geliştirici makinesi ve PR CI çalıştırmaları için kritik/high kayıtlar kapatılmalı. CI’daki `npm audit --omit=dev --audit-level=high` (`.github/workflows/ci.yml:76-77`) yalnız üretim dependency’lerini ve high+ seviyeyi kontrol ediyor; moderate `semver` bu nedenle komutu kırmıyor, dev advisories de hiç görünmüyor.

**Eylem:** Lockfile ve `overrides` sürümleri advisory’lerin düzeltilmiş aralığına yükseltilmeli; `npm audit` tam taraması CI’da fail-closed olacak şekilde eklenmeli. `npm audit fix` körlemesine çalıştırılmamalı; Next/ESLint ve production build doğrulanmalı.

Kaynaklar: [cross-spawn GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m), [cross-spawn GHSA-m6qr-m48x-3xhh](https://github.com/advisories/GHSA-m6qr-m48x-3xhh), [cross-spawn GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f), [minimatch GHSA-cf2h-pxjq-68xw](https://github.com/advisories/GHSA-cf2h-pxjq-68xw), [minimatch GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4), [minimatch GHSA-hqmv-qgp3-jx75](https://github.com/advisories/GHSA-hqmv-qgp3-jx75), [semver GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6).

### FUNC-01 — Query parametreli outgoing webhook URL’leri kapatılıyor

**Öncelik: P2.**

`validate_ai_base_url` (`crates/dca_server/src/ai.rs:306-312`) güvenlik gerekçesiyle URL query’sini reddediyor. Aynı fonksiyon `checked_external_https_client` üzerinden outgoing notification webhook için de çağrılıyor (`ai.rs:448-451`). `NOTIFY_WEBHOOK_URL` `main.rs:1038` civarında alınıyor ve istemci reddedildiğinde notifier `None` yapılarak kapatılıyor (`main.rs:1098-1112`). Sonuç: `https://host/hook?token=...` gibi query ile imzalanan webhook sağlayıcılarına bildirim gitmez.

**Eylem:** AI base URL kuralını koru; webhook’a özel doğrulayıcı ekle. HTTPS, public-IP/DNS pinning, yönlendirme kapatma ve SSRF kontrolleri aynı kalmalı; yalnız query parametreleri kontrollü biçimde kabul edilmeli, fragment/credential reddedilmeli. Query token’ı loglardan dışarıda tut. Query’li webhook için başarı, özel IP/metadata için ret testi ekle.

### QA-01 — UI yerleşim E2E testleri 16 görünümde ölçüm yapamıyor

**Öncelik: P2 — UI kalite kanıtı şu an eksik.**

`tests/ui/regression.spec.mjs:60-113` içindeki `measureLayout` ve `measureTargets` fonksiyonları Node tarafında tanımlı. `audit()` bunları `page.evaluate(() => ...)` callback’inden çağırıyor (`:117-119`). Playwright callback’i tarayıcı bağlamına serileştirdiğinde dış fonksiyonlar taşınmadığı için `ReferenceError: measureLayout is not defined` oluşuyor.

Chrome ile masaüstü + mobil toplam 36 testte **16 test başarısız oldu**; başarısız olan 8 görünümün iki viewport’ta yatay taşma, 12 px altı metin ve dokunma hedefi kontrolü hiç koşmadı. Diğer 20 akış testi geçti. Bu sonuç, uygulamada kesin layout kusuru olduğunu değil, layout kanıtının üretilemediğini gösterir.

**Eylem:** Ölçüm fonksiyonlarını `page.evaluate` içinde tanımla veya tarayıcıya açık kaynak metni olarak enjekte et. Hata senaryosunda testin doğrudan DOM metriğini üretip üretemediğini doğrula. 36 testin tamamı Chrome’da geçmeden UI regresyon kapısı açılmamalı.

### QA-02 — Test dosyaları lint’i kırıyor; CI bu alanı lint etmiyor

**Öncelik: P3.**

`npm run lint` başarısız: `tests/bot-status.test.mjs:9`, `tests/format.test.mjs:9`, `tests/venue-status.test.mjs:11` satırlarında `const module` kullanımı `@next/next/no-assign-module-variable` kuralını tetikliyor. Aynı değişken adını `compiledModule` gibi bir adla değiştirmek yeterli görünüyor.

CI `.github/workflows/ci.yml:93-94` ile yalnız `npx eslint src --quiet` çalıştırıyor; test dosyaları dışarıda kalıyor. `test:e2e` script’i `package.json:14` içinde var ama CI’da çağrılmıyor. UI E2E’nin CI kapısı olabilmesi için Playwright browser’ı kurulmalı ve test koşusu eklenmeli.

### OPS-01 — Canlı moda dair özel hesap parity kanıtı yok

**Öncelik: P1 canlıya çıkış kapısı; mevcut Paper çalışmasını engellemez.**

Mevcut health cevabı PAPER, Binance Testnet, Bybit Demo ve OKX Demo ortamlarını ayırıyor. Ancak bu denetimde özel hesap/anahtarla testnet’e emir gönderilmedi. Önceki uygulama durumu raporunda da testnet parity, gerçek hesap pozisyonunun hangi bot’a ait olduğunun belirsizliği, gerçek cihaz erişilebilirlik kontrolü ve senkron SQLite yazma modeli açık işler olarak belirtilmiş (`docs/denetim-raporu-2-uygulama-durumu.md`, “Açık kalan işler”).

**Eylem:** Aşağıdaki canlı hazırlık fazı tamamlanmadan mainnet API anahtarıyla emir kabulü verilmemeli. Bu, Daybreak’e bağlı değil; exchange’in kendi Demo/Testnet hesabı ve kontrollü test senaryolarıyla doğrulanabilir.

### OPS-02 — SSE’de uygulama PING olayı sessiz dönemde üretilmiyor

**Öncelik: P3 / protokol beklentisi.**

`async_stream_wrapper` (`crates/dca_server/src/main.rs:7304-7332`) 15 saniyelik süreyi `rx.recv().await` öncesi kontrol ediyor. Akış sessizken `recv` bloklandığı için özel `PING` olayı gönderilemiyor; kaynak kod yorumları da bu sınırı belirtiyor. Axum `KeepAlive` yorumları bağlantıyı açık tutuyor ve frontend `PING`’i tüketmeden atlıyor (`src/hooks/engine-stream.ts:197`), dolayısıyla bu turda kullanıcıya görünen kopma kanıtı yok. Başka SSE tüketicileri 15 saniyede bir uygulama PING’ine dayanıyorsa `tokio::select!` ile timer ve receive yarıştırılmalı.

## Doğrulama sonuçları

| Kontrol | Sonuç | Not |
|---|---:|---|
| `http://127.0.0.1:3000/` | PASS | `200 OK` |
| `http://127.0.0.1:3000/api/health` | PASS | `status=ok`, `db=ok`, 18 etkin bot, son tick 9 sn |
| `cargo test --workspace --locked --offline --no-fail-fast --quiet` | PASS | 406 test geçti, 0 başarısız; `PlaceUnknown` içindeki `side`/`qty` için dead-code uyarısı var |
| `npm run test:unit` | PASS | 46/46 |
| `npm test` | PASS | API sözleşme senaryoları 27/27 |
| `npx tsc --noEmit` | PASS | Tip kontrolü temiz |
| `npm run lint` | FAIL | Üç test dosyasında 3 lint hatası |
| Playwright masaüstü + mobil | FAIL | 36 testten 16’sı `measureLayout` kapsam hatasıyla düştü; 20 geçti |
| `npm audit` | FAIL | 1 critical, 1 high, 1 moderate advisory |
| `npm audit --omit=dev --audit-level=high` | PASS | Komut high+ eşiğinde geçti; production `semver` moderate kaydı hâlâ mevcut |
| `cargo audit --no-fetch` | FAIL | 16 advisory, 6 izinli bakım/yanked uyarısı |
| `cargo clippy --workspace --all-targets --locked` | PASS (uyarılarla) | CI adımı `continue-on-error`; server binasında 118, test binasında 124 uyarı raporlandı |
| `docker build --progress=plain --output=type=cacheonly .` | PASS | Rust release + `next build` + standalone paket tamamlandı; npm ci aynı 3 npm advisory’sini bildirdi |
| `git diff --check` | PASS | Hata yok; bazı dosyalarda LF/CRLF dönüşüm uyarısı var |

Rust testleri arasında strateji ve finans matematiği doğrulamaları da geçti. Bu testlerin geçmesi, borsa emir davranışı ve canlı hesap parity’sinin test edildiği anlamına gelmiyor.

## Önceliklendirilmiş uygulama planı

### Faz 0 — Güvenlik ve bildirim hatalarını kapat

1. Cargo paketlerini advisory’lere göre güncelle: `serde_json >=1.0.157`, `lettre >=0.11.26`, `url >=2.5.9`; SQLite için uyumlu `rusqlite` yükseltmesini planla.
2. npm `cross-spawn`, `minimatch`, `semver` sürümlerini düzeltilmiş aralığa taşı; kilit dosyasını güncelle. Dev ve prod taramasını ayrı ayrı raporlayan tam `npm audit` CI kapısı ekle.
3. Webhook URL doğrulamasını AI base URL doğrulamasından ayır; query token ve SSRF regresyon testlerini ekle.
4. Her yükseltmeden sonra Rust workspace testleri, TypeScript, birim/sözleşme testleri, audit’ler ve tam Docker derlemesi geçmeli.

**Çıkış ölçütü:** Ulaşılabilir runtime advisory’si kalmaması; dev-tool advisory’lerinin ya düzeltilmesi ya da gerekçeli ve süreli istisna kaydı olması; query’li webhook’un çalışması ve özel IP hedeflerinin hâlâ reddedilmesi.

### Faz 1 — Test güvenilirliği ve CI kapıları

1. Playwright ölçüm yardımcılarını tarayıcı bağlamına taşı; desktop ve mobile 36/36 testin ölçüm yaptığına dair assertion ekle.
2. CI’da Playwright tarayıcısını kurup E2E regresyonlarını çalıştır; bu kontrol başarısızsa PR geçmemeli.
3. Test değişken adlarını düzelt; CI lint kapsamını test dosyalarını da içerecek şekilde genişlet.
4. Clippy uyarılarını risk bazında azalt. Önce `unused`/mantık izlenimi veren uyarılar; sonra `-D warnings` kapısına geçiş.
5. UI için klavye gezinmesi, focus görünürlüğü, form etiketleri, renk kontrastı, dar viewport ve ekran okuyucu kabul listesi ekle.

**Çıkış ölçütü:** `npm run lint`, `npm run test:unit`, `npm test`, `npm run test:e2e`, `npx tsc --noEmit` ve Docker build CI’da yeşil.

### Faz 2 — PAPER / Demo / Testnet trading parity

Her ortam ayrı test kimliği ve ayrı DB verisiyle sınanmalı:

1. **PAPER:** deterministik fiyat, fee/funding, kısmi dolum ve cancel simülasyonu; raporlanan realized/unrealized PnL ve açık pozisyon doğruluğu.
2. **Exchange Demo/Testnet:** küçük/zararsız limit emirleri, kısmi dolum, reddedilen emir, timeout sonrası order-link sorgusu, cancel retry, rate limit, WS kesintisi ve reconnect.
3. **Uzlaştırma:** motor emir/pozisyon/fee kayıtlarını borsa cevabıyla zaman damgası, miktar ve sembol hassasiyetinde karşılaştırmalı. Bilinmeyen emir durumu yeni emir üretmemeli; operatör açıkça uzlaştırana dek risk artırımı bloklanmalı.
4. **Sahiplik:** aynı yöndeki manuel veya başka bot pozisyonunun bu bot’a yanlış bağlanmadığı kanıtlanmalı. Venue bunu ayıramıyorsa LIVE fail-closed kalmalı.
5. **Kill/freeze:** normal, bağlantı kesintisi ve restart koşullarında kill-switch, cancel ve pozisyon kapama yolunu kanıtla; bütün olaylar denetlenebilir şekilde kaydedilmeli.

**Çıkış ölçütü:** Tekrarlı emir yok; tüm fills ve iptaller uzlaştırılmış; bağlantı/timeout belirsizliğinde yeni risk yok; bakiye/fee/funding ve PnL venue karşısında açıklanabilir. Testler gerçek para değil venue Demo/Testnet ile yapılmalı.

### Faz 3 — Canlı güvenlik kabulü

Canlı mod ancak Faz 0-2 kapandıktan sonra:

- API anahtarı minimum izinli, para çekme izni kapalı ve mümkünse IP kısıtlı olmalı.
- Bot, sembol, emir ve portföy toplamı için ayrı sabit risk limitleri olmalı; UI’dan atlanamayan motor doğrulaması bulunmalı.
- Stale/eksik fiyat, metadata uyuşmazlığı, precision/min-notional reddi, API bakım veya DB yazma hatasında sistem yeni risk açmamalı.
- Kill-switch ve dondurma davranışı kayıp bağlantıda da tanımlı ve gözlenebilir olmalı.
- Restart/backup/restore kabulü, audit log saklama ve operatör alarmı tamamlanmalı.
- Mainnet’e geçiş ilk etapta düşük limit ve açık operatör gözetimi ile yapılmalı; genişletme ayrı kabul kararı olmalı.

## Kapanış

Yerel uygulama çalışır durumda ve temel matematik/API testleri yeşil. Raporlanan açıkların başında üretim bağımlılık advisory’leri ve E2E/lint kapılarının güvenilir olmaması geliyor. Daybreak olmadan kod ve yerel çalışma açısından denetim tamamlandı; exchange’e özel canlı parity için Daybreak yerine ilgili borsaların Demo/Testnet hesapları gerekir. Kod değişikliği yapılmadı; rapor yeni dosya olarak eklendi.

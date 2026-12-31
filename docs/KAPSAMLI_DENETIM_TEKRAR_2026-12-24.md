# DCABOT kapsamlı denetim — düzeltmeler ve tekrar doğrulama

**Tarih:** 24 Aralık 2026
**Dal:** `codex/apply-audit-2026-11-22`
**Daybreak:** Kullanılmadı
**Kapsam:** Önceki [kapsamlı denetim ve yol planındaki](KAPSAMLI_DENETIM_VE_YOL_PLANI_2026-12-24.md) düzeltmeler, Rust işlem motoru, bağımlılıklar, HTTP/API güvenliği, matematik testleri, UI/UX, CI ve yerel çalışma.

## Sonuç

Önceki rapordaki uygulanabilir güvenlik, işlev ve test altyapısı bulguları düzeltildi. Test kapsamını masaüstü, mobil, dar mobil ve tablet görünümlerine genişlettim; ikinci tam Playwright turu **52/52** geçti. Derin test sırasında hesaplayıcıda dar ekranda gerçek bir yatay taşma bulup düzelttim.

Yerel UI ve motor çalışıyor. Yerel sağlık ucu `200` ve motor/DB durumu `ok`. Bu sonuçlar PAPER ve borsa Demo/Testnet ortamlarındaki yerel çalışmayı doğrular; gerçek borsa hesabında emir/uzlaştırma testi yapılmadığı için **LIVE kullanıma hazır olunduğunu göstermez**.

## Önceki bulguların durumu

| Bulgu | Durum | Uygulanan düzeltme ve kalan sınır |
|---|---|---|
| SEC-01 — `serde_json` derin JSON stack overflow advisory’leri | **Düzeltildi** | Kilitli sürüm `1.0.157`. Advisory’deki `RawValue` sentinel örüntüsünü kapsayan derin JSON regresyon testi eklendi. `cargo audit` artık bu pakette açık bildirmiyor. |
| SEC-02 — SQLite native kütüphanesi advisory’si | **Düzeltildi** | `rusqlite` `0.31` → `0.41.1`, `libsqlite3-sys` `0.39.1`; gerekli olmayan varsayılan crate özellikleri kapatılıp `bundled` açık bırakıldı. Workspace testleri ve Docker release build geçti. |
| SEC-03 — `lettre`, `url` ve bağımlılık ağacı advisory’leri | **Güvenlik açıkları giderildi** | `lettre 0.11.26`, `url 2.5.9` ve güncel kilit dosyası. `cargo audit --no-fetch` açık bulmuyor; aşağıdaki üç bakım/yanked uyarısı sürüyor. |
| SEC-04 — npm kritik/yüksek/orta açıkları | **Düzeltildi** | `npm audit --audit-level=low`: **0 açık**. Güncel ağaçta `cross-spawn 7.1.2`, `minimatch 11.0.22`, `semver 7.8.6` ve `semver 6.3.2` var. |
| FUNC-01 — query parametreli webhook URL’sinin reddedilmesi | **Düzeltildi** | Webhook doğrulaması AI servis URL doğrulamasından ayrıldı. Query kimlik doğrulaması kabul edilirken HTTPS, public DNS/IP, SSRF kontrolleri, yönlendirme kapatma, credential ve fragment reddi korundu. Olumlu/olumsuz testler eklendi. |
| QA-01 — Playwright yerleşim yardımcılarının tarayıcı bağlamında bulunmaması | **Düzeltildi** | Ölçümler `page.evaluate` içinde çalışıyor; yatay taşma, 12 px altı yazı, 44×44 px dokunma hedefi, bilinmeyen API uçları ve tarayıcı JS hataları denetleniyor. |
| QA-02 — testlerin lint kapsamı dışında kalması | **Düzeltildi** | Tam `npm run lint` geçti. CI lint’in yanında Playwright E2E’yi de çalıştırıyor. |
| OPS-02 — sessiz SSE akışında PING gönderilmemesi | **Düzeltildi** | Timer ve receive `tokio::select!` ile yarışıyor; sanal zaman kullanan sessiz akış testi eklendi. |
| OPS-01 — borsaya özel Demo/Testnet emir ve uzlaştırma kabulü | **Açık, LIVE kapısı** | Kullanıcıya ait borsa Demo/Testnet anahtarlarıyla özel hesap senaryoları çalıştırılmadı. Daybreak olmadan da ilgili borsaların kendi Demo/Testnet ortamlarında tamamlanmalı. |

## Derin testte bulunan ve giderilen ek sorunlar

1. **Dar mobil hesaplayıcı taşması:** 320 px görünümde DCA/Grid ekranlarının içeriği yaklaşık 157 px yatay taşıyordu. Kök grid ve paylaşılan panel/tab bileşenlerinde `min-w-0` ve tek sütun mobil düzeni eklendi. Dört görünüm genişliğinde tekrar ölçüldü.
2. **Küçük metin ve dokunma alanları:** UI’daki 9–11 px sınıfları 12 px tabanına taşındı. Coarse pointer kontrolleri ile checkbox/radio etiketleri en az 44×44 px hedefe getirildi. Playwright hem genişliği hem yüksekliği ölçüyor.
3. **Gereksiz tarayıcı politikası uyarısı:** Chrome’un tanımadığı `browsing-topics=()` Permissions-Policy girdisi kaldırıldı. Yerelde doğrulanan başlık `camera=(), microphone=(), geolocation=()`.
4. **Dashboard’un soğuk açılış ölçümü:** Yerleşim testi yükleme durumunun bitmesini ve mock engine yanıtını bekliyor; böylece başlangıç iskeletini uygulamanın nihai yerleşimi gibi ölçmüyor.
5. **Belirsiz emir operatör bilgisi:** `PlaceUnknown` kritik olay metni taraf ve miktar bilgisini gösteriyor; uzlaştırma gerektiren durum daha açıklayıcı.

İlk tam Playwright turunda 52 testten biri, yerel Next dev sunucusunun Fast Refresh sırasında Knowledge ekranında `Invalid or unexpected token` tarayıcı hatası verdi. Hedefli tekrar geçti; ardından sunucu sabitken tam tur yeniden çalıştırıldı ve **52/52 geçti**. Hata tekrarlanmadı; dev sunucusu HMR zamanlaması şüphesi olarak kaydedildi. CI’da aynı testin yeniden görülmesi halinde production build üzerinden E2E koşusu ve stack/trace incelemesi gerekir.

## Tekrar doğrulama matrisi

| Kontrol | Sonuç | Ayrıntı |
|---|---:|---|
| Yerel UI `http://127.0.0.1:3000/` | **PASS** | HTTP 200 |
| Yerel `/api/health` | **PASS** | HTTP 200, `status=ok`, `db=ok`, 18 bot; son tick yaşı 7 sn |
| Execution environment ayrımı | **PASS** | `PAPER=INTERNAL_PAPER`, `BINANCE=BINANCE_TESTNET`, `BYBIT=BYBIT_DEMO`, `OKX=OKX_DEMO` |
| Rust workspace testleri | **PASS** | `cargo test --workspace --locked --offline --no-fail-fast --quiet`; 404 test, 0 başarısız |
| Rust clippy | **PASS, uyarılarla** | `cargo clippy --workspace --all-targets --locked --offline`; çıkış kodu 0. Server hedeflerinde çok sayıda mevcut uyarı var; bin hedefinde 114, test hedefinde 120 uyarı raporlandı. |
| Cargo advisory taraması | **PASS, uyarılarla** | 242 crate tarandı, güvenlik açığı yok; `chrono` ve `rustls-pemfile` bakım dışı, `pin-project-lite` yanked uyarısı kaldı. |
| npm advisory taraması | **PASS** | `npm audit --audit-level=low`: 0 açık |
| ESLint | **PASS** | `npm run lint` |
| TypeScript | **PASS** | `npx tsc --noEmit --incremental false` |
| UI birim testleri | **PASS** | `npm run test:unit`: 46/46 |
| Engine API sözleşme testleri | **PASS** | `npm test`: 27/27 senaryo; auth, validation, PAPER lifecycle, webhook, proxy ve CSRF kontrolleri |
| Playwright E2E | **PASS** | Chrome, 52/52. 1440×900 masaüstü, 390×844 mobil, 320×740 dar mobil, 768×1024 tablet; 8 ana ekranın taşma/yazı/touch kontrolleri ve etkileşim akışları. |
| Docker üretim derlemesi | **PASS** | Rust release binary, Next üretim build’i ve standalone paket başarıyla derlendi. `cacheonly` hedefi kullanıldı; imaj konteyneri başlatılmadı. |
| `git diff --check` | **PASS** | Boşluk hatası yok; Git bazı dosyalarda LF/CRLF dönüşümü uyarısı verdi. |
| `cargo fmt --all -- --check` | **FAIL** | Workspace genelinde yaklaşık 11.9 bin satırlık biçim farkı çıktısı üretti. Farklar çok sayıda mevcut/önceden değiştirilmiş Rust dosyasına yayılıyor. Kullanıcı değişikliklerini topluca yeniden biçimlendirmedim; biçim temizliği ayrı ve gözden geçirilebilir bir iş olmalı. |

E2E testleri bu yerel makinede Playwright’ın indirdiği Chromium yerine kurulu Chrome kanalıyla çalıştı. Gerçek cihaz, ekran okuyucu, klavye odak sırası ve renk kontrastı kabul turu bu doğrulamanın kapsamında değil.

## Kalan işler ve önerilen sıra

### 1. LIVE öncesi zorunlu Demo/Testnet kabulü

- Her borsada ayrı Demo/Testnet hesap ve ayrı test veri alanı kullan.
- Emir gönderme timeout’u sonrası aynı client order ID ile sorgulama; çift emir üretmediğini doğrula.
- Kısmi fill, reddedilen emir, iptal retry, rate limit, WebSocket kesintisi ve reconnect senaryolarını çalıştır.
- Borsa ile botun order/fill/fee/funding/pozisyon/PNL kayıtlarını sembol hassasiyetinde uzlaştır.
- Manuel/başka bot pozisyonunu yanlış sahiplenmediğini doğrula; sahiplik belirsizse risk artırmayı kapalı tut.
- Restart, DB yedeği/geri yükleme, kill switch ve freeze yollarını bağlantı arızasıyla birlikte doğrula.

### 2. Statik kalite borcu

- Workspace format farklarını ayrı küçük dilimler halinde değerlendir; her dosyanın mevcut diff’ini koru.
- Clippy uyarılarını modül ve önem sırasına göre azalt; önce güvenlik/yanlış davranış şüphesi taşıyan uyarılar, sonra genel temizlik.
- `chrono` ve `rustls-pemfile` için desteklenen alternatifleri değerlendir; `pin-project-lite` yanked uyarısını bağımlılık ağacı uygunsa çöz.

### 3. UI erişilebilirliği ve e2e kararlılığı

- Playwright testlerini CI’da koru; başarısızlıkta trace ve browser console stack’ini artefakt olarak al.
- E2E’yi kararlı production build ile de bir kez doğrula; HMR kaynaklı geçici dev testi hatasını ayır.
- Klavye-only gezinme, görünür focus, form label/ARIA, kontrast ve gerçek iOS/Android dokunma kabulünü ekle.

## Canlı moda ilişkin karar

Bu denetimden sonra bağımlılık açıkları, webhook query uyumluluğu, UI E2E ölçüm altyapısı, lint kapısı ve SSE idle PING bulguları kapandı. PAPER ve yerel API testleri başarılı. **Borsa Demo/Testnet parity, belirsiz emir uzlaştırması ve gerçek hesap pozisyon sahipliği kanıtlanmadan LIVE emir yolu açılmamalı.** Bu eksik Daybreak’e bağlı değil; borsaların kendi Demo/Testnet hesapları yeterli.

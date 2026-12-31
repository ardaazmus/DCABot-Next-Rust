// @ts-check
/**
 * UIX inceleme 2026-12-08 (F1.10) — belirlenimci UI regresyon testleri.
 *
 * Sahte motorla çalışır: gerçek motor gerekmez, canlı filoya bakılmaz,
 * hiçbir yazma isteği gönderilmez. Masaüstü, mobil (320/390) ve tablet (768)
 * projelerinde
 * koşar (playwright.config.mjs). Çalıştırma: npm run test:e2e
 */
import { test as base, expect } from "@playwright/test";
import { BOT_IDS } from "./fixtures.mjs";
import { createMockEngine } from "./mock-engine.mjs";

// Önce güvenlik ağı, sonra sahte motor: Playwright'ta son kayıt kazanır, yani
// motor yollarını sahte motor yanıtlar; onun eşleşmediği /api/engine* isteği
// hiçbir zaman sunucuya çıkmaz (engellenir) ve kayda geçer. Böylece bir test
// sahte motoru atlatsa bile canlı motora hiçbir istik gitmez.
const ENGINE_GUARD = /\/api\/engine/;
const ENGINE_ROUTE = /\/api\/(engine\/.*|stream)$/;

/** Örnek verideki uyarı sayısı (tests/risk-remedy.test.mjs ile aynı küme). */
const WARNING_COUNT = 11;

// `auto`: her test için kurulur — testin `engine`'i istemesine bakılmaz.
// (İlk koşuda otomatik olmayan fixture yalnız isteyen testlerde kuruldu; diğerleri
// canlı motora baktı. Olumlu kontrol bunun bir daha olmamasını sağlar.)
const test = base.extend({
  engine: [
    async ({ page }, use) => {
      const engine = createMockEngine();
      const pageErrors = [];
      page.on("pageerror", (error) => pageErrors.push(error.stack ?? error.message));
      await page.route(ENGINE_GUARD, (route) => {
        engine.log.blocked.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`);
        return route.abort("blockedbyclient");
      });
      await page.route(ENGINE_ROUTE, (route) => engine.handle(route));
      await use(engine);
      // Olumlu kontrol: sayfa motoru sordu ve sahte motor yanıtladı.
      expect(engine.log.gets.length, "sahte motor hiç istek almadı — test canlı veriye bakmış olabilir").toBeGreaterThan(0);
      expect(engine.log.blocked, "sahte motorun eşleşmediği motor isteği engellendi").toEqual([]);
      // Güvenlik ağı: bir regresyon testi asla yazma isteği göndermemeli.
      expect(engine.log.mutations, "regresyon testi motora yazma isteği gönderdi").toEqual([]);
      expect(pageErrors, "sayfada yakalanmamış JavaScript hatası oluştu").toEqual([]);
    },
    { auto: true },
  ],
});

const isMobileProject = (testInfo) => testInfo.project.name.includes("mobile");

async function open(page, path) {
  await page.goto(path, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await expect(page.locator("header")).toContainText("DCABOT", { timeout: 60_000 });
}

const card = (page, id) => page.locator(`[data-bot-id="${id}"]`);

async function audit(page) {
  // page.evaluate serializes only its callback. Keep all DOM helpers inside
  // that callback so they exist in the browser execution context.
  return page.evaluate(() => {
    const measureLayout = () => {
      const doc = document.documentElement;
      const visualWidth = window.visualViewport?.width ?? doc.clientWidth;
      let overflowPx = 0;
      const smallText = [];
      const overflowingElements = [];
      for (const el of document.querySelectorAll("body *")) {
        if (el.closest("nextjs-portal")) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        let ancestor = el;
        let anchoredToLayoutViewport = false;
        let containedByScrollRegion = false;
        while (ancestor && ancestor !== document.body) {
          const ancestorStyle = getComputedStyle(ancestor);
          const ancestorRect = ancestor.getBoundingClientRect();
          if (
            ancestorStyle.position === "fixed" &&
            ancestorRect.left <= 1 &&
            Math.abs(ancestorRect.right - window.innerWidth) <= 1
          ) {
            anchoredToLayoutViewport = true;
            break;
          }
          if (["auto", "scroll", "hidden", "clip"].includes(ancestorStyle.overflowX)) {
            containedByScrollRegion = true;
            break;
          }
          ancestor = ancestor.parentElement;
        }
        if (anchoredToLayoutViewport || containedByScrollRegion) continue;
        const rightOverflow = Math.max(0, Math.ceil(rect.right - visualWidth - 1));
        const leftOverflow = Math.max(0, Math.ceil(-rect.left - 1));
        if (rightOverflow === 0 && leftOverflow === 0) continue;
        overflowPx = Math.max(overflowPx, rightOverflow, leftOverflow);
        const style = getComputedStyle(el);
        const parent = el.parentElement;
        overflowingElements.push({
          element: `${el.tagName.toLowerCase()}.${String(el.className).split(/\s+/).slice(0, 3).join(".")}`,
          right: Math.round(rect.right),
          width: Math.round(rect.width),
          computedWidth: style.width,
          minWidth: style.minWidth,
          transform: style.transform,
          display: style.display,
          gridTemplateColumns: style.gridTemplateColumns,
          parent: parent ? `${parent.tagName.toLowerCase()}.${String(parent.className).split(/\s+/).slice(0, 2).join(".")}` : null,
          parentWidth: parent ? Math.round(parent.getBoundingClientRect().width) : null,
          text: (el.textContent ?? "").trim().slice(0, 40),
        });
      }
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const text = (node.nodeValue ?? "").trim();
        if (!text) continue;
        const el = node.parentElement;
        if (!el || el.closest("svg,script,style,noscript,nextjs-portal")) continue;
        if (el.getClientRects().length === 0) continue;
        const style = getComputedStyle(el);
        if (style.visibility === "hidden") continue;
        const size = parseFloat(style.fontSize);
        if (size < 11.99) {
          smallText.push({
            text: text.slice(0, 32),
            size,
            where: `${el.tagName.toLowerCase()}.${String(el.className).split(/\s+/).slice(0, 3).join(".")}`,
          });
        }
      }
      return {
        overflowPx,
        viewport: {
          innerWidth: window.innerWidth,
          visualWidth: window.visualViewport?.width ?? null,
          clientWidth: doc.clientWidth,
          documentScrollWidth: doc.scrollWidth,
          bodyWidth: document.body.getBoundingClientRect().width,
          bodyScrollWidth: document.body.scrollWidth,
          viewportMeta: document.querySelector('meta[name="viewport"]')?.content ?? null,
        },
        overflowingElements,
        smallText,
      };
    };

    const measureTargets = () => {
      const selector = "a[href],button,input,select,textarea,summary,[role=button],[role=tab],[role=menuitem],[role=option]";
      const small = [];
      for (const el of document.querySelectorAll(selector)) {
        if (el.closest("nextjs-portal")) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const style = getComputedStyle(el);
        if (style.visibility === "hidden" || style.pointerEvents === "none" || el.hasAttribute("disabled")) continue;
        let target = el;
        if ((el.tagName === "INPUT" && ["checkbox", "radio"].includes(el.type)) || el.tagName === "SELECT") {
          target = el.closest("label") ?? el;
        }
        const box = target.getBoundingClientRect();
        if (box.width < 43.5 || box.height < 43.5) {
          small.push({
            name: (el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || el.getAttribute("placeholder") || el.tagName).trim().slice(0, 36),
            w: Math.round(box.width * 10) / 10,
            h: Math.round(box.height * 10) / 10,
          });
        }
      }
      return small;
    };

    return { ...measureLayout(), smallTargets: measureTargets() };
  });
}

function describeSmallText(items, limit = 12) {
  return items
    .slice(0, limit)
    .map((i) => `"${i.text}" ${i.size}px @ ${i.where}`)
    .join("\n  ");
}

/* ------------------------------------------------------------------ */
/* Görünümler: genel yerleşim                                          */
/* ------------------------------------------------------------------ */

const VIEWS = [
  ["kokpit", "/?view=dashboard"],
  ["filo", "/?view=fleet"],
  ["stüdyo", `/?view=studio&botId=${BOT_IDS.warn}`],
  ["sihirbaz", "/?view=wizard"],
  ["hesaplayıcı", "/?view=calc"],
  ["backtest", "/?view=backtest"],
  ["bilgi", "/?view=knowledge"],
  ["ayarlar", "/?view=settings"],
];

/** Bilinen dokunma hedefi borcu (mobil, görünüm başına): Faz 2'de sıfırlanacak.
 *  Sayı yükselirse test düşer — yeni küçük düğme eklenemez. */
const TOUCH_BUDGET = {
  kokpit: 0,
  filo: 0,
  "stüdyo": 0,
  sihirbaz: 0,
  hesaplayıcı: 0,
  backtest: 0,
  bilgi: 0,
  ayarlar: 0,
};

for (const [name, path] of VIEWS) {
  test(`${name}: yatay taşma yok, yazı tabanı 12 px, bilinmeyen uç yok`, async ({ page, engine }, testInfo) => {
    await open(page, path);
    // Soğuk Next dev derlemesinde footer, görünümden önce çizilebilir. İçerik
    // görünene ve sahte motordan en az bir yanıt gelene kadar denetleme.
    await expect(page.locator("main")).not.toContainText("Görünüm yükleniyor", { timeout: 60_000 });
    await expect.poll(() => engine.log.gets.length, { timeout: 60_000 }).toBeGreaterThan(0);
    await expect(page.locator("footer")).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    const result = await audit(page);
    await testInfo.attach("layout-audit", {
      body: JSON.stringify(
        {
          overflowPx: result.overflowPx,
          viewport: result.viewport,
          overflowingElements: result.overflowingElements,
          smallText: result.smallText.length,
          smallTargets: result.smallTargets.length,
          unknownEndpoints: engine.log.unknown,
          smallTextSample: result.smallText.slice(0, 40),
          smallTargetSample: result.smallTargets.slice(0, 40),
        },
        null,
        2,
      ),
      contentType: "application/json",
    });
    expect(
      result.overflowPx,
      `${name}: sayfa ${result.overflowPx}px yatay taşıyor (viewport ${JSON.stringify(result.viewport)}); taşanlar: ${JSON.stringify(result.overflowingElements.slice(0, 24))}`,
    ).toBeLessThanOrEqual(1);
    expect(result.smallText.length, `${name}: 12 px altı yazı (${result.smallText.length}):\n  ${describeSmallText(result.smallText)}`).toBe(0);
    expect(engine.log.unknown, `${name}: sahte motorun tanımadığı uçlar`).toEqual([]);
    if (isMobileProject(testInfo)) {
      const budget = TOUCH_BUDGET[name] ?? 0;
      expect(
        result.smallTargets.length,
        `${name}: 44 px altı dokunma hedefi (${result.smallTargets.length}, bütçe ${budget}): ${result.smallTargets
          .slice(0, 15)
          .map((t) => `${t.name}(${t.w}×${t.h})`)
          .join(", ")}`,
      ).toBeLessThanOrEqual(budget);
    }
  });
}

/* ------------------------------------------------------------------ */
/* Filo                                                                */
/* ------------------------------------------------------------------ */

test("filo: arama 'sui' yalnız SUI botlarını bırakır", async ({ page }) => {
  await open(page, "/?view=fleet");
  await expect(page.locator("[data-bot-id]")).toHaveCount(8, { timeout: 60_000 });
  const search = page.getByLabel("Filo arama (bot adı veya sembol)");
  await search.fill("sui");
  await expect(page.locator("[data-bot-id]")).toHaveCount(2);
  await expect(card(page, BOT_IDS.suiGrid)).toContainText("SUI Izgara");
  await expect(card(page, BOT_IDS.suiDca)).toContainText("sui-2");
  await expect(card(page, BOT_IDS.btcDca)).toHaveCount(0);
  await expect(page.getByText(/Bot Filosu \(2 \/ 8\)/)).toBeVisible();
});

test("filo: durum rozeti ve durum filtresi insan diliyle", async ({ page }) => {
  await open(page, "/?view=fleet");
  await expect(page.locator("[data-bot-id]")).toHaveCount(8, { timeout: 60_000 });

  // Ham motor kodu ipucunda, insan dili rozette.
  await expect(card(page, BOT_IDS.suiGrid).locator('span[title="RUNNING"]')).toHaveText(/Çalışıyor/);
  await expect(card(page, BOT_IDS.paused).locator('span[title="PAUSED"]')).toHaveText(/Duraklatıldı/);
  await expect(card(page, BOT_IDS.stopped).locator('span[title="STOPPED"]')).toHaveText(/Durdu/);

  const filter = page.getByLabel("Durum filtresi");
  await expect(filter.locator("option")).toHaveText(["Durum: Tümü", "Çalışıyor", "Duraklatıldı", "Donduruldu", "Durdu"]);
  await filter.selectOption("STOPPED");
  await expect(page.locator("[data-bot-id]")).toHaveCount(1);
  await expect(card(page, BOT_IDS.stopped)).toBeVisible();
});

test("filo: tehlikeli marj erimesi çözümü ve Stüdyo düğmesini gösterir", async ({ page }) => {
  await open(page, "/?view=fleet");
  const danger = card(page, BOT_IDS.btcDca);
  await expect(danger).toBeVisible({ timeout: 60_000 });
  await expect(danger).toContainText("ERİME %62.0");
  await expect(danger).toContainText("LİKİDASYONA YAKIN");
  await expect(danger).not.toContainText("(M07)");
  await expect(danger).toContainText("Çözüm: Stüdyo'da ek teminat ekleyin ya da pozisyonu küçültün.");
  // Tehlike eşiğinin altındaki botta çözüm satırı yok.
  await expect(card(page, BOT_IDS.warn)).toContainText("ERİME %15.0");
  await expect(card(page, BOT_IDS.warn).getByText(/Çözüm:/)).toHaveCount(0);

  await danger.getByRole("button", { name: "Stüdyo'da aç" }).click();
  await expect(page).toHaveURL(new RegExp(`view=studio&botId=${BOT_IDS.btcDca}`));
  await expect(page.getByText("BTC Merdiven").first()).toBeVisible();
});

/* ------------------------------------------------------------------ */
/* Stüdyo — uyarılara çare                                             */
/* ------------------------------------------------------------------ */

test("stüdyo: her uyarının çözümü ve düğmesi var", async ({ page }) => {
  await open(page, `/?view=studio&botId=${BOT_IDS.warn}`);
  const panel = page.getByRole("status").filter({ hasText: "RİSK UYARILARI" });
  await expect(panel).toContainText(`RİSK UYARILARI (${WARNING_COUNT})`, { timeout: 60_000 });

  const items = panel.locator("li");
  await expect(items).toHaveCount(WARNING_COUNT);
  for (let i = 0; i < WARNING_COUNT; i += 1) {
    await expect(items.nth(i)).toContainText("Çözüm:");
    // Her uyarıda tam bir düğme var: uyarı çözümsüz kalmaz.
    await expect(items.nth(i).getByRole("button")).toHaveCount(1);
  }
  // Yalnız stop uyarısı mevcut botta düzeltilir; diğerleri yeni kurulum ister.
  await expect(panel.getByRole("button", { name: "Stop'u düzenle" })).toHaveCount(1);
  await expect(panel.getByRole("button", { name: "Yeni bot kur" })).toHaveCount(WARNING_COUNT - 1);
  await expect(panel.getByText("Bu ayar mevcut botta değiştirilemez; yalnız yeni kurulumda düzelir.")).toHaveCount(WARNING_COUNT - 1);
});

test("stüdyo: 'Stop'u düzenle' Ayarlar sekmesine götürür", async ({ page }) => {
  await open(page, `/?view=studio&botId=${BOT_IDS.warn}`);
  const panel = page.getByRole("status").filter({ hasText: "RİSK UYARILARI" });
  await expect(panel).toContainText(`RİSK UYARILARI (${WARNING_COUNT})`, { timeout: 60_000 });

  await expect(page.getByRole("tab", { name: "Genel" })).toHaveAttribute("aria-selected", "true");
  await panel.getByRole("button", { name: "Stop'u düzenle" }).click();
  await expect(page.getByRole("tab", { name: "Ayarlar" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("region", { name: "TradingView Webhook (3Commas Sinyali)" })).toBeVisible();
});

test("stüdyo: 'Yeni bot kur' sihirbaza götürür", async ({ page }) => {
  // Uyarı paneli Genel sekmesinde: Ayarlar'a geçince ekrandan kalkar, bu yüzden
  // iki düğme ayrı koşularda denenir.
  await open(page, `/?view=studio&botId=${BOT_IDS.warn}`);
  const panel = page.getByRole("status").filter({ hasText: "RİSK UYARILARI" });
  await expect(panel).toContainText(`RİSK UYARILARI (${WARNING_COUNT})`, { timeout: 60_000 });

  await panel.getByRole("button", { name: "Yeni bot kur" }).first().click();
  await expect(page).toHaveURL(/view=wizard/);
});

/* ------------------------------------------------------------------ */
/* Kokpit — defterin "neden" satırı                                    */
/* ------------------------------------------------------------------ */

test("kokpit: defter kazanma oranının sonucu neden açıklamadığını söyler", async ({ page }) => {
  await open(page, "/?view=dashboard");
  const ledger = page.getByRole("region", { name: "Kapanan İşlemler Defteri (Closed Deals)" });
  await expect(ledger).toBeVisible({ timeout: 60_000 });

  // Özet: 9 küçük kâr / 3 büyük zarar → %75 kazanma, net −$78.
  await expect(ledger.getByText(/Net Kâr:\s*[-−]\$78\.00/)).toBeVisible();
  await expect(ledger.getByText("%75", { exact: true })).toBeVisible();
  await expect(ledger.getByText("9W / 3L")).toBeVisible();

  const note = ledger.getByRole("note", { name: "Özetin açıklaması" });
  await expect(note).toContainText("Kazanma oranı %75 olduğu hâlde toplam zarardasın");
  await expect(note).toContainText("5.3 katını götürüyor");
  await expect(note).toContainText("(ort. kâr +$11.50 · ort. zarar -$60.50).");
  // Sayıya ek eklenmiş ifade yok.
  await expect(note).not.toContainText(/%75['’]/);

  // Çıkış nedenleri insan diliyle.
  await expect(ledger.getByText("KÂR AL (TP)")).toHaveCount(9);
  await expect(ledger.getByText("ZARAR DURDUR (SL)")).toHaveCount(1);
  await expect(ledger.getByText("LİKİDASYON", { exact: true })).toHaveCount(1);
  await expect(ledger.getByText("KAPANIŞ (NEDEN KAYDEDİLMEDİ)")).toHaveCount(1);

  const rows = ledger.locator("tbody tr");
  await expect(rows).toHaveCount(12);

  await ledger.getByRole("button", { name: "Zararlı işlemleri göster" }).click();
  await expect(rows).toHaveCount(3);
  await expect(ledger.getByText("Yalnız zararlı işlemler")).toBeVisible();
  await expect(ledger.getByText("Tabloda 3 işlem gösteriliyor; özet satırı tüm işlemlere aittir.")).toBeVisible();
  // Filtre yalnız tabloyu süzer; özet değişmez ve açıklama satırı gizlenir.
  await expect(ledger.getByText(/Net Kâr:\s*[-−]\$78\.00/)).toBeVisible();
  await expect(note).toHaveCount(0);

  await ledger.getByRole("button", { name: "Sonuç filtresini kaldır" }).click();
  await expect(rows).toHaveCount(12);
  await expect(note).toBeVisible();
});

/* ------------------------------------------------------------------ */
/* Alt çubuk — borsa durumu                                            */
/* ------------------------------------------------------------------ */

test("alt çubuk: üç borsa da bağlıyken üçünü de sayar", async ({ page }) => {
  await open(page, "/?view=fleet");
  const footer = page.locator("footer");
  await expect(footer).toContainText("BYBIT · BINANCE · OKX BAĞLI", { timeout: 60_000 });
});

test("alt çubuk: erişilemeyen borsayı adıyla söyler", async ({ page, engine }) => {
  engine.world.maintenance.venues[2] = { venue: "OKX", ok: false, error: "timeout", ms: 5000 };
  await open(page, "/?view=fleet");
  const footer = page.locator("footer");
  await expect(footer).toContainText("BYBIT · BINANCE BAĞLI · OKX ERİŞİLEMİYOR", { timeout: 60_000 });
  await expect(footer.getByText(/ERİŞİLEMİYOR/).locator("..")).toHaveAttribute("title", "OKX: timeout");
});

test("alt çubuk: motor kapalıyken dürüst söyler", async ({ page, engine }) => {
  engine.world.healthOff = true;
  await open(page, "/?view=fleet");
  // İlk render'da motor henüz yokken de "MOTOR ÇEVRİMDIŞI" yazılır; asıl denenmesi
  // gereken, motorun hata verdiğinin iletilmesinden SONRAKI durumdur. Bu yüzden
  // sağlık sorusunun yanıtlandığı beklenir, sonra bir tur daha verilir.
  await expect.poll(() => engine.log.gets.filter((path) => path === "/api/health").length).toBeGreaterThan(0);
  await page.waitForTimeout(1200);
  await expect(page.locator("footer")).toContainText("MOTOR ÇEVRİMDIŞI");
  await expect(page.locator("footer")).toContainText("KORUMA — (motor çevrimdışı)");
  await expect(page.getByLabel("Motor çevrimdışı (CORE OFFLINE)")).toBeVisible();
});

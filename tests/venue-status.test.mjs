// Alt çubuk borsa durumu (src/lib/venue-status.ts) — birim testleri.
// Harici servis yok: TS kaynağı anında derlenip data: URL'sinden içe aktarılır
// (tests/auth-session.test.mjs ile aynı düzen). Yalnızca tipler içe aktarılır,
// çıktı modülü bağımlılıksızdır.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/venue-status.ts", import.meta.url), "utf8");
const compiledModule = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { venueFootprint, venueFootprintTitle } = await import(
  `data:text/javascript;base64,${Buffer.from(compiledModule).toString("base64")}`
);

const probe = (venue, ok, extra = {}) => ({ venue, ok, ms: 40, ...extra });
const ok = (venue) => probe(venue, true);
const fail = (venue, error) => probe(venue, false, { error });
const names = (footprint) => footprint.items.map((item) => item.venue);

test("motor kapalıyken borsa iddiası yok", () => {
  const footprint = venueFootprint({ online: false, supported: ["BYBIT"], probes: [ok("BYBIT")] });
  assert.equal(footprint.tone, "down");
  assert.equal(footprint.label, "MOTOR ÇEVRİMDIŞI");
  assert.deepEqual(footprint.items, []);
});

test("eski hata: yalnız OKX bağlıyken rozet OKX'i gösterir, BYBIT'i değil", () => {
  // Sabit "BYBIT BAĞLI" yazısı desteklenen-liste kontrolüyle yeşildi.
  const supported = ["BYBIT", "BINANCE", "OKX"];
  assert.equal(supported.includes("BYBIT"), true);
  const footprint = venueFootprint({ online: true, supported, probes: [fail("BYBIT", "timeout"), fail("BINANCE", "timeout"), ok("OKX")] });
  assert.equal(footprint.tone, "warn");
  assert.equal(footprint.label, "OKX BAĞLI · BYBIT · BINANCE ERİŞİLEMİYOR");
  assert.deepEqual(names(footprint), ["BYBIT", "BINANCE", "OKX"]);
  assert.equal(footprint.items[0].state, "fail");
  assert.equal(footprint.items[2].state, "ok");
});

test("tüm borsalar bağlı: tek yeşil özet", () => {
  const footprint = venueFootprint({ online: true, supported: ["BYBIT", "BINANCE", "OKX"], probes: [ok("BYBIT"), ok("BINANCE"), ok("OKX")] });
  assert.equal(footprint.tone, "ok");
  assert.equal(footprint.label, "BYBIT · BINANCE · OKX BAĞLI");
  assert.equal(footprint.items[0].detail, "40 ms");
  assert.equal(venueFootprintTitle(footprint), undefined);
});

test("hiçbir borsa bağlı değil: arıza tonu", () => {
  const footprint = venueFootprint({ online: true, supported: ["BYBIT", "OKX"], probes: [fail("BYBIT", "401 unauthorized"), fail("OKX", "  ")] });
  assert.equal(footprint.tone, "down");
  assert.equal(footprint.label, "BYBIT · OKX ERİŞİLEMİYOR");
  assert.equal(footprint.items[0].detail, "401 unauthorized");
  // Hata metni boşsa kendi cümlesi yazılır; tooltip'te "BYBIT: " gibi eksik kalmaz.
  assert.equal(footprint.items[1].detail, "erişilemiyor");
  assert.equal(venueFootprintTitle(footprint), "BYBIT: 401 unauthorized · OKX: erişilemiyor");
});

test("yoklama henüz yokken desteklenen listeden 'yoklanıyor' durumu", () => {
  for (const probes of [null, undefined, [], [probe("", true)]]) {
    const footprint = venueFootprint({ online: true, supported: ["BYBIT", "OKX", "OKX"], probes });
    assert.equal(footprint.tone, "warn", `probes=${JSON.stringify(probes)}`);
    assert.equal(footprint.label, "BORSALAR YOKLANIYOR");
    assert.deepEqual(names(footprint), ["BYBIT", "OKX"]);
    assert.ok(footprint.items.every((item) => item.state === "unknown"));
  }
  const bare = venueFootprint({ online: true, supported: null, probes: null });
  assert.deepEqual(bare.items, []);
  assert.equal(bare.label, "BORSALAR YOKLANIYOR");
});

test("aynı borsa iki kez gelirse ilk yoklama kazanır", () => {
  const footprint = venueFootprint({ online: true, supported: [], probes: [fail("OKX", "timeout"), ok("OKX")] });
  assert.deepEqual(names(footprint), ["OKX"]);
  assert.equal(footprint.tone, "down");
});

test("özellik: adlar özette tam birer kez geçer, ton bağlılık örüntüsüyle tutarlıdır", () => {
  const all = ["BYBIT", "BINANCE", "OKX"];
  // 3^3 = 27 bağlantı örüntüsünün tamamı (borsa başına: bağlı / erişilemiyor / yok).
  for (let mask = 0; mask < 27; mask += 1) {
    let m = mask;
    const probes = all
      .map((venue) => {
        const kind = m % 3;
        m = Math.floor(m / 3);
        return kind === 0 ? ok(venue) : kind === 1 ? fail(venue, "x") : null;
      })
      .filter(Boolean);
    const footprint = venueFootprint({ online: true, supported: all, probes });
    if (probes.length === 0) {
      // Hiçbiri yoklanmamış: ad iddiası yok, desteklenen liste "bilinmiyor" kalır.
      assert.equal(footprint.tone, "warn");
      assert.equal(footprint.label, "BORSALAR YOKLANIYOR");
      assert.ok(footprint.items.every((item) => item.state === "unknown"));
      continue;
    }
    for (const item of footprint.items) {
      assert.equal(footprint.label.split(item.venue).length - 1, 1, footprint.label);
    }
    const upCount = footprint.items.filter((item) => item.state === "ok").length;
    const downCount = footprint.items.filter((item) => item.state === "fail").length;
    if (downCount === 0) {
      assert.equal(footprint.tone, "ok");
      assert.ok(footprint.label.endsWith(" BAĞLI"));
    } else if (upCount === 0) {
      assert.equal(footprint.tone, "down");
      assert.ok(footprint.label.endsWith(" ERİŞİLEMİYOR"));
    } else {
      assert.equal(footprint.tone, "warn");
      assert.ok(footprint.label.includes(" BAĞLI · "));
      assert.ok(footprint.label.endsWith(" ERİŞİLEMİYOR"));
    }
  }
});

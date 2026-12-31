// Arama katlaması (src/lib/search.ts) — birim + özellik (property) testleri.
// Harici servis yok: TS kaynağı anında derlenip data: URL'sinden içe aktarılır
// (tests/auth-session.test.mjs ile aynı düzen).
//
// Özellik testleri tohumlu bir üreteçle (mulberry32) çalışır: her koşuda aynı
// girdiler üretilir, bir hata tekrarlanabilir.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const searchSource = readFileSync(new URL("../src/lib/search.ts", import.meta.url), "utf8");
const searchModule = ts.transpileModule(searchSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { foldSearch, searchMatches } = await import(
  `data:text/javascript;base64,${Buffer.from(searchModule).toString("base64")}`
);

/* ---------------------------------- üreteç ---------------------------------- */

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(0xdca2026);
const pick = (items) => items[Math.floor(rand() * items.length)];
const randInt = (low, high) => low + Math.floor(rand() * (high - low + 1));

const ALPHABET = [
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 -_.",
  // Türkçe: noktalı/noktasız ı ve aksanlı harfler
  "İ", "ı", "Ş", "ş", "Ğ", "ğ", "Ü", "ü", "Ö", "ö", "Ç", "ç",
  // birleşik işaretler: üstte nokta, kesme aksanı
  "\u0307", "\u0301",
  // bağlama duyarlı küçük harf (sözcük sonu sigma) ve diğer alfabeler
  "Σ", "σ", "ς", "Ω", "ω", "Ж", "ж", "東", "🤖",
  // küçük harfe çevrilince başka bir kod noktasına inen karakter
  "\u212a", // KELVİN SIGN → k
  "é", "ß",
];
const ASCII_ONLY = ALPHABET.slice(0, 65).join("");
const randomString = (alphabet = ALPHABET, maxLength = 12) =>
  Array.from({ length: randInt(0, maxLength) }, () => pick(alphabet)).join("");

/** Kod noktası sınırlarında rastgele bir alt dizi (astral karakterleri bölmez). */
function randomSlice(text) {
  const points = Array.from(text);
  const start = randInt(0, points.length);
  const end = randInt(start, points.length);
  return points.slice(start, end).join("");
}

/* ------------------------------ hedefli regresyonlar ------------------------------ */

test("Filo araması: 'sui' sorgusu SUIUSDT botunu bulur (eski hata: Türkçe I→ı)", () => {
  // Eski davranışın kanıtı — yerel-bağımlı küçültme kaydı "suıusdt" yapıyor.
  assert.equal("SUIUSDT".toLocaleLowerCase("tr").includes("sui"), false);
  assert.equal(searchMatches("sui", ["Suİ Kopyası", "SUIUSDT"]), true);
  assert.equal(searchMatches("SUI", ["sui grid", "suiusdt"]), true);
  assert.equal(searchMatches("sui", ["ETHUSDT"]), false);
});

test("noktalı ve noktasız ı her yönden eşleşir", () => {
  const variants = ["I", "ı", "İ", "i"];
  for (const query of variants) {
    for (const field of variants) {
      assert.equal(searchMatches(query, [field]), true, `query=${query} field=${field}`);
    }
  }
  assert.equal(searchMatches("ıstanbul", ["İSTANBUL-1"]), true);
  assert.equal(searchMatches("ISLEM", ["işlem-2"]), true);
});

test("Türkçe aksanları aramada yok sayılır", () => {
  assert.equal(searchMatches("islemci", ["İşlemci-3"]), true);
  assert.equal(searchMatches("Şİşe", ["şişe grid"]), true);
  assert.equal(searchMatches("funding", ["FUNDING", "Kaldıraç"]), true);
  assert.equal(searchMatches("ögren", ["Öğren"]), true);
});

test("boş sorgu her kaydı eşler; eksik alanlar yok sayılır", () => {
  assert.equal(searchMatches("", ["herhangi"]), true);
  assert.equal(searchMatches("   ", ["herhangi"]), true);
  assert.equal(searchMatches("  btc ", ["BTCUSDT"]), true);
  assert.equal(searchMatches("btc", [null, undefined, "BTCUSDT"]), true);
  assert.equal(searchMatches("btc", [null, undefined]), false);
  assert.equal(searchMatches("btc", []), false);
});

test("katlama harf büyüklüğünü, noktalı/noktasız ı'yı ve aksanları kaldırır", () => {
  assert.equal(foldSearch("SUIUSDT"), "suiusdt");
  assert.equal(foldSearch("İşlemci"), "islemci");
  assert.equal(foldSearch("ŞĞÜÖÇ şğüöç"), "sguoc sguoc");
  assert.equal(foldSearch("i\u0307"), "i");
  assert.equal(foldSearch("ΟΣ ος"), "οσ οσ");
  assert.equal(foldSearch("\u212a"), "k");
});

test("'ı' + nokta birleşik işareti tek katlamada düzelir (sıra regresyonu)", () => {
  // Eski sıra (önce nokta kuralı) bunu "i̇" bırakıyordu; ikinci katlamada "i" oluyordu.
  assert.equal(foldSearch(`ı\u0307f`), "if");
  assert.equal(foldSearch(`İ\u0307`), "i");
});

/* -------------------------------- özellik testleri ------------------------------- */

test("özellik: kaydın her alt dizisi sorgu olarak yazıldığında kayıt bulunur", () => {
  for (let n = 0; n < 5000; n += 1) {
    const record = randomString();
    const query = randomSlice(record);
    // Yalnız başındaki birleşik nokta aranın tükettiği bir karakterdir (İ → i);
    // tek başına aranabilir bir harf değil.
    if (query.startsWith("\u0307")) continue;
    assert.equal(
      searchMatches(query, [record, "diğer-alan"]),
      true,
      `record=${JSON.stringify(record)} query=${JSON.stringify(query)}`,
    );
  }
});

test("özellik: katlama kendi üzerine idempotenttir ve büyük harf taşımaz", () => {
  const foldedLetters = /[A-ZıİŞşĞğÜüÖöÇçς]/u;
  for (let n = 0; n < 20000; n += 1) {
    const value = randomString();
    const once = foldSearch(value);
    assert.equal(foldSearch(once), once, `value=${JSON.stringify(value)}`);
    assert.equal(foldedLetters.test(once), false, `value=${JSON.stringify(value)} → ${JSON.stringify(once)}`);
  }
});

test("özellik: sonuç, iki tarafın önceden katlanmasına bağlı değildir", () => {
  for (let n = 0; n < 20000; n += 1) {
    const query = randomString();
    const record = randomString();
    assert.equal(
      searchMatches(query, [record]),
      searchMatches(foldSearch(query), [foldSearch(record)]),
      `query=${JSON.stringify(query)} record=${JSON.stringify(record)}`,
    );
  }
});

test("özellik: ASCII girdide sonuç, büyük-küçük harf duyarsız alt dizi aramasıyla aynıdır", () => {
  const randomAscii = () => randomString(ASCII_ONLY, 16);
  for (let n = 0; n < 20000; n += 1) {
    const query = randomAscii();
    const record = randomAscii();
    const oracle = record.toLowerCase().includes(query.trim().toLowerCase());
    assert.equal(
      searchMatches(query, [record]),
      oracle,
      `query=${JSON.stringify(query)} record=${JSON.stringify(record)}`,
    );
  }
});

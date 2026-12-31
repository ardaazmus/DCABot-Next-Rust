// Para gösterimi ve kâr/zarar yönü (src/lib/format.ts) — birim + özellik testleri.
// Harici servis yok: TS kaynağı anında derlenip data: URL'sinden içe aktarılır.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/format.ts", import.meta.url), "utf8");
const compiledModule = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { fmtUsd, fmtUsdSigned, fmtFrac, fracToNum, pnlSign } = await import(
  `data:text/javascript;base64,${Buffer.from(compiledModule).toString("base64")}`
);

test("tam sıfır işaretsiz gösterilir (eski hata: +$0.00)", () => {
  assert.equal(fmtUsdSigned(0), "$0.00");
  assert.equal(fmtUsdSigned("0"), "$0.00");
  assert.equal(fmtUsdSigned("0/1"), "$0.00");
  assert.equal(fmtUsdSigned(-0), "$0.00");
  assert.equal(fmtUsdSigned("0", 4), "$0.0000");
  assert.equal(pnlSign(0), "zero");
  assert.equal(pnlSign(-0), "zero");
  assert.equal(pnlSign("0/7"), "zero");
});

test("pozitif ve negatif önceki gibi işaretli", () => {
  assert.equal(fmtUsdSigned("1234.5"), "+$1,234.50");
  assert.equal(fmtUsdSigned(-12), "-$12.00");
  assert.equal(fmtUsdSigned("-326569203/4000"), "-$81,642.30");
  assert.equal(fmtUsdSigned(0.004, 1), "+$0.0");
  assert.equal(fmtUsdSigned(null), "—");
  assert.equal(fmtUsdSigned("abc"), "—");
  assert.equal(pnlSign("1/3"), "pos");
  assert.equal(pnlSign("-1/3"), "neg");
  assert.equal(pnlSign(null), "unknown");
  assert.equal(pnlSign("x"), "unknown");
  assert.equal(pnlSign(NaN), "unknown");
});

test("bilinçli sayı biçimi korunur: ondalık nokta, binlik virgül", () => {
  // src/lib/format.ts başındaki karar: değerler motor girişine kopyalanabilir kalmalı.
  assert.equal(fmtUsd("1234.56"), "$1,234.56");
  assert.equal(fmtFrac("81642.3", 2), "81,642.30");
  assert.equal(fmtFrac("326569203/4000", 2), "81,642.30");
});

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

test("özellik: işaret, yön ve gösterim her girdide tutarlıdır", () => {
  const rand = mulberry32(0xdca7001);
  const randomValue = () => {
    const kind = Math.floor(rand() * 4);
    if (kind === 0) return 0;
    if (kind === 1) return (rand() - 0.5) * 1e6;
    // Motorun "n/d" rasyon dizgesi
    const n = Math.floor(rand() * 1e9) - 5e8;
    const d = 1 + Math.floor(rand() * 1e6);
    return `${Math.trunc(n)}/${d}`;
  };
  for (let i = 0; i < 20000; i += 1) {
    const value = randomValue();
    const sign = pnlSign(value);
    const shown = fmtUsdSigned(value, 2);
    const numeric = fracToNum(value);
    if (numeric === 0) {
      assert.equal(sign, "zero", String(value));
      assert.equal(shown, "$0.00", String(value));
    } else if (numeric > 0) {
      assert.equal(sign, "pos", String(value));
      assert.ok(shown.startsWith("+$"), `${value} → ${shown}`);
    } else {
      assert.equal(sign, "neg", String(value));
      assert.ok(shown.startsWith("-$"), `${value} → ${shown}`);
    }
  }
});

// Bot durum etiketleri (src/lib/bot-status.ts) — birim testleri.
// Harici servis yok: TS kaynağı anında derlenip data: URL'sinden içe aktarılır.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/bot-status.ts", import.meta.url), "utf8");
const compiledModule = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { BOT_STATUS_LABELS, botStatusLabel } = await import(
  `data:text/javascript;base64,${Buffer.from(compiledModule).toString("base64")}`
);

// Motor sözleşmesindeki dört durum (engine-types BotStatus).
const ENGINE_STATUSES = ["RUNNING", "PAUSED", "STOPPED", "FROZEN"];

test("her motor durumunun Türkçe etiketi var ve ham kod gösterilmiyor", () => {
  assert.deepEqual(Object.keys(BOT_STATUS_LABELS).sort(), [...ENGINE_STATUSES].sort());
  for (const status of ENGINE_STATUSES) {
    const label = botStatusLabel(status);
    assert.equal(label.length > 0, true, status);
    assert.equal(/[A-Z]{3,}/.test(label), false, `${status} → ${label} hâlâ kod içeriyor`);
    assert.notEqual(label, status);
  }
  assert.equal(botStatusLabel("RUNNING"), "Çalışıyor");
  assert.equal(botStatusLabel("PAUSED"), "Duraklatıldı");
  assert.equal(botStatusLabel("STOPPED"), "Durdu");
  assert.equal(botStatusLabel("FROZEN"), "Donduruldu");
});

test("tanınmayan durum kodu olduğu gibi geçer", () => {
  for (const unknown of ["ERROR", "ARCHIVED", "", "running"]) {
    assert.equal(botStatusLabel(unknown), unknown);
  }
});

test("rozetteki CSS uppercase Türkçe'de yanlış harf üretmez", () => {
  // html lang="tr": tarayıcı "i" → "İ", "ı" → "I" yapar. Etiketlerde noktalı
  // "i" yoksa sonuç her yerde (locale'siz toUpperCase ile) aynıdır.
  for (const status of ENGINE_STATUSES) {
    const label = BOT_STATUS_LABELS[status];
    assert.equal(label.includes("i"), false, `${status} → ${label}: noktalı i`);
    assert.equal(label.includes("İ"), false, `${status} → ${label}: büyük İ`);
    assert.equal(label.toUpperCase(), label.toLocaleUpperCase("tr"));
  }
});

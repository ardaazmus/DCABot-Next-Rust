// Uyarı → çözüm tablosu (src/lib/risk-remedy.ts) — birim testleri.
// Kaynak taraması: motorun ürettiği her uyarı kodu tabloda çözümsüz kalmamalı.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { loadTs } from "./helpers/load-ts.mjs";

const { warningRemedy, REMEDY_CODES } = await loadTs("src/lib/risk-remedy.ts");

const CORE = fileURLToPath(new URL("../mini-services/dca-core/crates", import.meta.url));

test("motorun ürettiği her uyarı kodunun çözümü var", () => {
  // Motor: AdvisoryWarning::warn/info(...) çağrıları ve struct literalleri.
  // Rust dosyalarındaki birim testleri (#[cfg(test)]) örnek kod içerir; atlanır.
  const sources = [
    `${CORE}/dca_strategy/src/advisory.rs`,
    `${CORE}/dca_server/src/main.rs`,
  ].map((file) => readFileSync(file, "utf8").split("#[cfg(test)]")[0]);
  const codes = new Set();
  for (const source of sources) {
    for (const m of source.matchAll(/AdvisoryWarning::(?:warn|info)\(\s*"([A-Z0-9_]+)"/g)) codes.add(m[1]);
    for (const m of source.matchAll(/AdvisoryWarning\s*\{\s*code:\s*"([A-Z0-9_]+)"/g)) codes.add(m[1]);
  }
  // main.rs'de struct literali `AdvisoryWarning {` + yeni satır + `code:` biçiminde.
  for (const m of sources[1].matchAll(/AdvisoryWarning\s*\{[^}]*?code:\s*"([A-Z0-9_]+)"/g)) codes.add(m[1]);
  const engineCodes = [...codes];
  assert.ok(engineCodes.length >= 11, `motor kodları bulunamadı: ${engineCodes}`);
  for (const code of engineCodes) {
    assert.ok(warningRemedy(code), `çözümsüz uyarı kodu: ${code}`);
  }
});

test("tablodaki her kod çözülebilir ve geçerli bir yola sahiptir", () => {
  for (const code of REMEDY_CODES) {
    const remedy = warningRemedy(code);
    assert.ok(remedy, code);
    assert.ok(remedy.action.length >= 20, `${code}: çözüm cümlesi anlamsız kısa`);
    assert.ok(["stop-loss", "new-bot"].includes(remedy.route), `${code}: bilinmeyen yol ${remedy.route}`);
    assert.ok(remedy.button.length > 0, code);
    // Cümle emir kipinde biter ve sayıya ek almaz.
    assert.ok(/[a-zçğıöşü]\./.test(remedy.action), `${code}: ${remedy.action}`);
    assert.equal(/\d['’]/.test(remedy.action), false, `${code}: sayıya ek eklenmiş: ${remedy.action}`);
  }
});

test("yalnız stop uyarısı mevcut botta düzeltilebilir; politika uyarıları yeni kurulum ister", () => {
  assert.equal(warningRemedy("M20_SL_CONFLICT").route, "stop-loss");
  // Politika kaynaklı uyarılar: motorun mevcut botun politikasını değiştiren yolu yok.
  for (const code of ["OPENING_SALVO_DISABLED", "SESSION_OVERRIDE", "MACRO_OVERRIDE", "GAP_CONSOLIDATION_OFF", "MULTI_SAFETY_RISK", "DD_BREAKER_OFF", "OPTIMISTIC_FILL"]) {
    assert.equal(warningRemedy(code).route, "new-bot", code);
  }
});

test("tanınmayan koda çözüm uydurulmaz", () => {
  for (const code of ["", "X_Y", "constructor", "__proto__", "toString", "m20_sl_conflict", "M99_UNKNOWN"]) {
    assert.equal(warningRemedy(code), null, code);
  }
});

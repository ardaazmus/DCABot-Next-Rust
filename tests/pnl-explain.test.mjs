// "Neden" satırı (src/lib/pnl-explain.ts) — birim + özellik testleri.
// Özet, motorun /api/deals hesabıyla aynı kurallarla üretilir; açıklama yalnız
// o sayıları söyleyebilir, kendi başına sayı uyduramaz.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fmtUsd, fmtUsdSigned } from "./helpers/format.mjs";
import { loadTs } from "./helpers/load-ts.mjs";

const { explainPnl } = await loadTs("src/lib/pnl-explain.ts");

const round2 = (x) => Math.round(x * 100) / 100;

/** Motorun net_outcome + profit_factor_from_net_values hesabının karşılığı. */
function engineSummary(nets) {
  let total = 0;
  let wins = 0;
  let losses = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  for (const net of nets) {
    total += net;
    if (net > 0) {
      wins += 1;
      grossProfit += net;
    } else {
      losses += 1;
      grossLoss += Math.abs(net);
    }
  }
  const ratio = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;
  const profitFactor = ratio > 99.99 ? 99.99 : round2(ratio);
  return {
    totalNetPnl: round2(total),
    wins,
    losses,
    winRate: nets.length ? round2((wins / nets.length) * 100) : 0,
    profitFactor,
    grossProfit: round2(grossProfit),
    grossLoss: round2(grossLoss),
    avgWin: wins ? round2(grossProfit / wins) : 0,
    avgLoss: losses ? round2(grossLoss / losses) : 0,
  };
}

test("görülen vaka: %89.8 kârlı ama toplam zararda → asimetri sayılarla açıklanır", () => {
  const summary = engineSummary([...Array(159).fill(3.15), ...Array(18).fill(-174.06)]);
  const explanation = explainPnl(summary);
  assert.equal(explanation.kind, "loss-despite-wins");
  assert.equal(explanation.showLosses, true);
  assert.ok(explanation.text.startsWith("Kazanma oranı %89.8 olduğu hâlde toplam zarardasın"), explanation.text);
  // 174.06 / 3.15 = 55.3 → "55×"; ortalamalar özetin kendi sayılarıdır.
  assert.ok(explanation.text.includes(`${Math.round(174.06 / 3.15)} katını`), explanation.text);
  assert.ok(explanation.text.includes(`ort. kâr ${fmtUsdSigned(summary.avgWin)} · ort. zarar ${fmtUsdSigned(-summary.avgLoss)}`), explanation.text);
});

test("brüt kârlı, net zararlı → maliyet açıklaması (1. öncelik)", () => {
  const explanation = explainPnl({ totalNetPnl: -100, totalGrossPnl: 500, totalFees: 400, totalFunding: 200, wins: 7, losses: 3, winRate: 70 });
  assert.equal(explanation.kind, "costs");
  assert.equal(explanation.showLosses, false);
  assert.equal(
    explanation.text,
    `İşlemler brütte kârlıydı (${fmtUsdSigned(500)}); komisyon ve funding maliyeti (${fmtUsd(600)}) bu kârı aşıp sonucu zarara çevirdi.`,
  );
});

test("az kazanan ama kârlı → ters yönde asimetri", () => {
  const explanation = explainPnl({ totalNetPnl: 1000, wins: 5, losses: 10, winRate: 33.33, avgWin: 300, avgLoss: 50 });
  assert.equal(explanation.kind, "profit-despite-losses");
  assert.equal(explanation.showLosses, false);
  assert.ok(explanation.text.includes("olduğu hâlde kârdasın"), explanation.text);
  assert.ok(explanation.text.includes("6 katını kazandırıyor"), explanation.text);
});

test("oran ile sonuç aynı yöndeyse bir şey demez", () => {
  assert.equal(explainPnl(engineSummary([10, 10, -1])), null);
  assert.equal(explainPnl(engineSummary([-10, -10, 1])), null);
  assert.equal(explainPnl(engineSummary([10, -10])), null);
  assert.equal(explainPnl(engineSummary([])), null);
  assert.equal(explainPnl(null), null);
  assert.equal(explainPnl(undefined), null);
  assert.equal(explainPnl({ totalNetPnl: null }), null);
  assert.equal(explainPnl({ totalNetPnl: Number.NaN, wins: 3, losses: 1 }), null);
});

test("eski motor (ort. kâr/zarar alanı yok): PF'den yaklaşık türetir, '≈' ile işaretler", () => {
  const summary = engineSummary([...Array(159).fill(3.15), ...Array(18).fill(-174.06)]);
  const legacy = { totalNetPnl: summary.totalNetPnl, wins: summary.wins, losses: summary.losses, winRate: summary.winRate, profitFactor: summary.profitFactor };
  const explanation = explainPnl(legacy);
  assert.equal(explanation.kind, "loss-despite-wins");
  assert.ok(explanation.text.includes("ort. kâr ≈"), explanation.text);
  assert.ok(explanation.text.includes("ort. zarar ≈"), explanation.text);
  // Türeyen çoklar, motorun tam değerleriyle aynı katı verir.
  assert.ok(explanation.text.includes(`${Math.round(summary.avgLoss / summary.avgWin)} katını`), explanation.text);
});

test("PF de yoksa sayı uydurmaz; çelişkiyi yine söyler", () => {
  const explanation = explainPnl({ totalNetPnl: -50, wins: 9, losses: 1, winRate: 90 });
  assert.equal(explanation.kind, "loss-despite-wins");
  assert.equal(explanation.text, "Kazanma oranı %90 olduğu hâlde toplam zarardasın: zararlı işlemler kârlılardan büyük.");
  assert.equal(explanation.showLosses, true);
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

test("özellik: açıklama yalnız gerçek bir çelişkide görünür ve yalnız özetin sayılarını kullanır", () => {
  const rand = mulberry32(0xdca1208);
  const shown = new Set();
  for (let n = 0; n < 5000; n += 1) {
    const count = 1 + Math.floor(rand() * 40);
    // Değerler: küçük kârlar, büyük zararlar, sıfırlar ve sıradan işlemler karışık.
    const nets = Array.from({ length: count }, () => {
      const kind = rand();
      if (kind < 0.15) return 0;
      if (kind < 0.55) return Math.round((rand() * 8 + 0.5) * 100) / 100;
      return -Math.round((rand() * 300 + 1) * 100) / 100;
    });
    const summary = engineSummary(nets);
    summary.totalGrossPnl = round2(summary.totalNetPnl + Math.round(rand() * 400) / 10);
    const costs = Math.round((summary.totalGrossPnl - summary.totalNetPnl) * 10000) / 10000;
    summary.totalFees = costs / 2;
    summary.totalFunding = costs / 2;
    const explanation = explainPnl(summary);

    // Beklenen tür, özetin kendisinden bağımsız hesaplanır.
    const expectedCosts = summary.totalNetPnl < 0 && summary.totalGrossPnl > 0 && summary.totalFees + summary.totalFunding > 0;
    const expectedLoss = summary.totalNetPnl < 0 && summary.winRate >= 50;
    const expectedProfit = summary.totalNetPnl > 0 && summary.winRate < 50;
    const expectedKind = expectedCosts ? "costs" : expectedLoss ? "loss-despite-wins" : expectedProfit ? "profit-despite-losses" : null;
    assert.equal(explanation?.kind ?? null, expectedKind, JSON.stringify(summary));
    if (!explanation) continue;
    shown.add(explanation.kind);

    // "Zararlı işlemleri göster" yalnız zarar deseninde anlamlıdır.
    assert.equal(explanation.showLosses, explanation.kind === "loss-despite-wins", explanation.text);

    if (explanation.kind === "costs") {
      assert.ok(explanation.text.includes(fmtUsd(summary.totalFees + summary.totalFunding)), explanation.text);
      assert.ok(explanation.text.includes(fmtUsdSigned(summary.totalGrossPnl)), explanation.text);
      continue;
    }
    // Metindeki oran özetin oranıdır (bir ondalık; yuvarlama farkı en çok 0,05).
    const shownRate = /Kazanma oranı %([\d.]+) olduğu/.exec(explanation.text)?.[1];
    assert.ok(shownRate, explanation.text);
    assert.ok(Math.abs(Number(shownRate) - summary.winRate) <= 0.05 + 1e-9, explanation.text);

    // Çok (kat), özetin yuvarlanmış ortalamalarından türer ve daima 1'den büyüktür.
    const multiple = explanation.kind === "loss-despite-wins" ? summary.avgLoss / summary.avgWin : summary.avgWin / summary.avgLoss;
    const kat = /(\S+) katını/.exec(explanation.text)?.[1];
    if (Number.isFinite(multiple) && multiple > 1 && kat) {
      assert.equal(kat, multiple < 10 ? String(Math.round(multiple * 10) / 10) : String(Math.round(multiple)), explanation.text);
    } else if (kat) {
      assert.ok(Number.isFinite(multiple), explanation.text);
    }
  }
  // Üç desen de gerçekten üretilmiş olmalı (test boş geçmesin).
  assert.deepEqual([...shown].sort(), ["costs", "loss-despite-wins", "profit-despite-losses"]);
});

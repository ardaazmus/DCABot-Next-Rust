/* Sahte motor verisi — sentetik, belirlenimci, kişisel veri içermez.
 *
 * UIX inceleme 2026-12-08 (F1.10): canlı motora bağlı testler filonun o anki
 * hâline bağlıydı; "uyarılı bot", "tehlikeli marj erimesi", "kazanma oranı
 * yüksek olduğu hâlde zarar" gibi durumlar canlıda hiç bulunmuyordu. Bu modül
 * o durumları kesin olarak üretir. Yanıt biçimleri canlı motorun yanıt
 * iskeletinden (anahtar + tür) çıkarıldı; değerler uydurmadır.
 *
 * Kural: dosyada gerçek bot adı, gerçek tutar, gerçek anahtar yok.
 */

const POLICY_STRICT = Object.freeze({
  session_guard: "ENFORCE",
  opening_salvo_buffer: "ENFORCE",
  gap_consolidation: "ENFORCE",
  macro_blackout: "ENFORCE",
  regime_filter: "PERMISSIVE_WITH_WARNING",
  m20_sl_ladder_guard: "PERMISSIVE_WITH_WARNING",
  grid_fee_breaker: "PERMISSIVE_WITH_WARNING",
  session_type: "CRYPTO_24_7",
  active_safety_orders: 1,
  daily_dd_breaker_pct: "2",
  fill_model: "REALISTIC",
});

/** Tüm korumalar gevşetilmiş politika → motor 11 uyarının hepsini üretir. */
const POLICY_LOOSE = Object.freeze({
  ...POLICY_STRICT,
  session_guard: "PERMISSIVE_WITH_WARNING",
  opening_salvo_buffer: "PERMISSIVE_WITH_WARNING",
  gap_consolidation: "PERMISSIVE_WITH_WARNING",
  macro_blackout: "PERMISSIVE_WITH_WARNING",
  session_type: "US_EQUITY",
  active_safety_orders: 3,
  daily_dd_breaker_pct: "0",
  fill_model: "OPTIMISTIC",
});

const BASE_CONFIG = Object.freeze({
  kind: "DCA_LONG",
  symbol: "BTCUSDT",
  base_order_size: "200",
  safety_order_size: "100",
  max_safety_orders: 2,
  step_scale: "1.2",
  volume_scale: "1.1",
  deviation_pct: "0.005",
  target_profit_pct: "0.004",
  combined_target_profit: "50",
  use_net_tp: true,
  leverage: "1",
  sizing_mode: "QUOTE_NOTIONAL",
  stop_loss_pct: null,
  cooldown_bars: 0,
  entry_signal: null,
  entry_trigger: "INSTANT",
  grid_levels: 10,
  grid_lower: "70000",
  grid_upper: "90000",
  grid_mode: "arithmetic",
  grid_trail: false,
  trailing_enabled: false,
  trailing_trigger_pct: "1",
  trailing_deviation_pct: "0.5",
  hedge_ratio: "1",
  hedge_drawdown_trigger_pct: "6",
  pine_script: null,
  pine_inputs: {},
});

const EMPTY_STATS = Object.freeze({
  avg_price: null,
  cumulative_fees: "0.00000000",
  cumulative_funding: "0.00000000",
  deal_id: null,
  deals_closed: 0,
  entry_trigger: "INSTANT",
  entry_trigger_met: false,
  losses: 0,
  next_safety_level: null,
  next_safety_price: null,
  phase: "Idle",
  position_direction: 1,
  position_qty: "0.00000000",
  realized_gross: "0.00000000",
  realized_net: "0",
  safety_triggered: 0,
  sl_price: null,
  tp_price: null,
  trailing_peak: null,
  trailing_state: null,
  wins: 0,
});

function makeBot(spec) {
  const riskPolicy = spec.riskPolicy ?? POLICY_STRICT;
  return {
    id: spec.id,
    name: spec.name,
    venue: spec.venue,
    mode: "PAPER",
    executionEnvironment: spec.executionEnvironment ?? `${spec.venue}_DEMO`,
    status: spec.status ?? "RUNNING",
    interval: "15m",
    leverage: spec.leverage ?? "1",
    marginMode: spec.marginMode ?? false,
    cash: spec.cash ?? "2000",
    equityNow: spec.equityNow ?? spec.cash ?? "2000",
    imUsed: spec.imUsed ?? "0",
    unrealizedNow: spec.unrealizedNow ?? "0",
    cumulativeFees: spec.cumulativeFees ?? "0",
    cumulativeFunding: "0",
    hedgeCumulativeFees: "0",
    hedgeCumulativeFunding: "0",
    hedgeEquityNow: null,
    markPrice: spec.markPrice ?? "50000",
    liqPrice: spec.liqPrice ?? null,
    breakerTripped: false,
    kernelHalted: spec.kernelHalted ?? false,
    kernelHaltedReason: spec.kernelHaltedReason ?? null,
    regime: "NORMAL",
    entrySignalMet: null,
    kind: spec.kind,
    symbol: spec.symbol,
    riskPolicy,
    config: { ...BASE_CONFIG, kind: spec.kind, symbol: spec.symbol, leverage: spec.leverage ?? "1", stop_loss_pct: spec.stopLossPct ?? null, risk_policy: riskPolicy },
    stats: { ...EMPTY_STATS, ...(spec.stats ?? {}) },
    warnings: spec.warnings ?? [],
  };
}

/** Motorun üretebileceği 11 uyarı kodu (tests/risk-remedy.test.mjs ile aynı küme). */
export const ALL_WARNINGS = Object.freeze([
  { code: "M20_SL_CONFLICT", severity: "WARN", title: "Stop ↔ Merdiven Çatışması", message: "Stop-Loss seviyeniz güvenlik merdiveninin toplam sapmasından dar; safety order #2 erişilemez. Erken stop durumunda kalan kademelere ayrılan sermaye ölü kalır." },
  { code: "NEGATIVE_FEE_MARGIN", severity: "WARN", title: "Negatif Komisyon Marjı", message: "Izgara adım aralığınız (0.100000) borsa komisyon toplamından (g_min 0.120000) dar; her al-sat turunda net bakiyeniz komisyona erir." },
  { code: "OPENING_SALVO_DISABLED", severity: "WARN", title: "Açılış Salvosu Açık", message: "Bar açılış tamponu kapalı: ilk saniyelerdeki sahte hareketlerde anında alım yapılabilir." },
  { code: "SESSION_OVERRIDE", severity: "WARN", title: "Seans Dışı İşlem", message: "Seans koruması gevşetildi: piyasa kapalıyken de emir üretilebilir." },
  { code: "MACRO_OVERRIDE", severity: "WARN", title: "Makro Kara Penceresi Kapalı", message: "Makro olay kara penceresi kapalı: FOMC/TÜFE anında yeni emir açılabilir." },
  { code: "GAP_CONSOLIDATION_OFF", severity: "INFO", title: "Gap Konsolidasyonu Kapalı", message: "Fiyat boşluklarında atlanan seviyeler tek dolumda birleştirilmez." },
  { code: "MULTI_SAFETY_RISK", severity: "WARN", title: "Eşzamanlı Güvenlik Emri", message: "Aynı anda 3 güvenlik emri borsada bekleyecek — flash-crash iğnesinde tüm seviyeler aynı anda dolabilir." },
  { code: "DD_BREAKER_OFF", severity: "WARN", title: "Günlük Zarar Devre Kesici Kapalı", message: "Günlük zarar sınırı yok: kötü bir günde zarar durdurulmaz." },
  { code: "OPTIMISTIC_FILL", severity: "WARN", title: "İyimser Dolum Modeli", message: "Dolum modeli iyimser: emirler gerçekte olduğundan daha kolay dolar sayılır." },
  { code: "M02_FEE_GUARD", severity: "WARN", title: "Komisyon Güvenlik Perdesi", message: "Hedef kâr bir alış-satış turunun komisyon toplamının altında." },
  { code: "M03_STRESS_COLLATERAL", severity: "WARN", title: "Şok Teminatı Eksik", message: "Şok senaryosunda merdivenin son 2 kademesi için teminat yetersiz; o kademeler bekletilir." },
]);

export const BOT_IDS = Object.freeze({
  suiGrid: "b-sui-grid",
  btcDca: "b-btc-dca",
  warn: "b-warn",
  paused: "b-paused",
  stopped: "b-stopped",
  frozen: "b-frozen",
  zero: "b-zero",
  suiDca: "b-sui-dca",
});

/**
 * Kapanan işlemler: 9 küçük kâr, 3 büyük zarar. Özet motorun formülleriyle
 * tutarlı olacak şekilde bu listeden türetilir:
 *   net = brüt − komisyon − funding; kâr = net > 0.
 * Beklenen özet: brüt −72, komisyon 6, net −78, 9W/3L, kazanma %75,
 * PF 0.57, ort. kâr 11.5, ort. zarar 60.5 → "5.3 kat" cümlesi.
 */
const DEAL_SPECS = Object.freeze([
  ...Array.from({ length: 9 }, (_, i) => ({ bot: "suiGrid", reason: "TP", gross: 12, fees: 0.5, funding: 0, offsetMin: 20 + i * 35 })),
  { bot: "warn", reason: "SL", gross: -60, fees: 0.5, funding: 0, offsetMin: 15 },
  { bot: "warn", reason: "LIQUIDATION", gross: -60, fees: 0.5, funding: 0, offsetMin: 400 },
  { bot: "paused", reason: "CLOSE", gross: -60, fees: 0.5, funding: 0, offsetMin: 900 },
]);

const round2 = (x) => Math.round(x * 100) / 100;
const round4 = (x) => Math.round(x * 10000) / 10000;

function isoDate(ts) {
  return new Date(ts).toISOString().slice(0, 10);
}

function isoTime(ts) {
  return new Date(ts).toISOString().slice(11, 19);
}

function buildDeals(bots, now) {
  const deals = DEAL_SPECS.map((spec, index) => {
    const bot = bots.find((b) => b.id === BOT_IDS[spec.bot]);
    const closedTs = now - spec.offsetMin * 60_000;
    const net = spec.gross - spec.fees - spec.funding;
    return {
      id: `deal-${String(index + 1).padStart(4, "0")}`,
      botId: bot.id,
      botName: bot.name,
      symbol: bot.symbol,
      kind: bot.kind,
      venue: bot.venue,
      dealNo: index + 1,
      closedTs,
      date: isoDate(closedTs),
      time: isoTime(closedTs),
      reason: spec.reason,
      grossPnl: spec.gross,
      fees: spec.fees,
      funding: spec.funding,
      netPnl: net,
      wins: net > 0 ? 1 : 0,
      losses: net > 0 ? 0 : 1,
      result: net > 0 ? "WIN" : "LOSS",
    };
  });
  // Motor sırası: en yeni önce.
  return deals.sort((a, b) => b.closedTs - a.closedTs);
}

/** deals.rs profit_factor_from_net_values ile aynı: kâr toplamı / zarar toplamı, üst sınır 99.99. */
function profitFactorFromNet(values) {
  let positive = 0;
  let negative = 0;
  for (const value of values) {
    if (!Number.isFinite(value)) continue;
    if (value > 0) positive += value;
    else if (value < 0) negative += Math.abs(value);
  }
  if (negative > 0) {
    const ratio = positive / negative;
    return !Number.isFinite(ratio) || ratio > 99.99 ? 99.99 : round2(ratio);
  }
  return positive > 0 ? 99.99 : 0;
}

/** Motorun /api/deals özeti (deals.rs list_deals ile aynı yuvarlama). */
export function summarizeDeals(deals) {
  let totalGross = 0;
  let totalFees = 0;
  let totalFunding = 0;
  let wins = 0;
  let losses = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let totalNet = 0;
  for (const d of deals) {
    totalGross += d.grossPnl;
    totalFees += d.fees;
    totalFunding += d.funding;
    totalNet += d.netPnl;
    if (d.netPnl > 0) {
      wins += 1;
      grossProfit += d.netPnl;
    } else {
      losses += 1;
      grossLoss += Math.abs(d.netPnl);
    }
  }
  const total = deals.length;
  const profitFactor = profitFactorFromNet(deals.map((d) => d.netPnl));
  return {
    totalNetPnl: round2(totalNet),
    totalGrossPnl: round2(totalGross),
    totalFees: round4(totalFees),
    totalFunding: round4(totalFunding),
    wins,
    losses,
    winRate: total > 0 ? round2((wins / total) * 100) : 0,
    profitFactor,
    avgDealProfit: total > 0 ? round2(totalNet / total) : 0,
    grossProfit: round2(grossProfit),
    grossLoss: round2(grossLoss),
    avgWin: wins > 0 ? round2(grossProfit / wins) : 0,
    avgLoss: losses > 0 ? round2(grossLoss / losses) : 0,
  };
}

function buildEquity(now, days) {
  const points = [];
  const start = now - days * 86_400_000;
  for (let ts = start; ts <= now; ts += 3_600_000) {
    const day = (ts - start) / 86_400_000;
    points.push({ equity: Math.round((20000 + Math.sin(day * 0.9) * 120 - day * 3) * 100) / 100, ts });
  }
  return points;
}

function buildDailyPnl(deals, now) {
  const days = [];
  const today = new Date(now);
  const startOfToday = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  for (let i = 13; i >= 0; i -= 1) {
    const dayTs = startOfToday - i * 86_400_000;
    const date = isoDate(dayTs);
    const ofDay = deals.filter((d) => d.date === date);
    const wins = ofDay.filter((d) => d.netPnl > 0).length;
    const losses = ofDay.length - wins;
    const netPnl = round2(ofDay.reduce((s, d) => s + d.netPnl, 0));
    days.push({
      date,
      dayTs,
      netPnl,
      grossPnl: round2(ofDay.reduce((s, d) => s + d.grossPnl, 0)),
      fees: round4(ofDay.reduce((s, d) => s + d.fees, 0)),
      funding: round4(ofDay.reduce((s, d) => s + d.funding, 0)),
      count: ofDay.length,
      wins,
      losses,
      winRate: ofDay.length ? round2((wins / ofDay.length) * 100) : 0,
    });
  }
  const withDeals = days.filter((d) => d.count > 0);
  const pick = (cmp) => (withDeals.length ? withDeals.reduce((a, b) => (cmp(b, a) ? b : a)) : null);
  const day = (d) => (d ? { date: d.date, count: d.count, netPnl: d.netPnl } : null);
  return {
    days,
    summary: {
      bestDay: day(pick((b, a) => b.netPnl > a.netPnl)),
      worstDay: day(pick((b, a) => b.netPnl < a.netPnl)),
      profitableDays: days.filter((d) => d.netPnl > 0).length,
      unprofitableDays: days.filter((d) => d.netPnl < 0).length,
      neutralDays: days.filter((d) => d.netPnl === 0).length,
      totalDeals: deals.length,
      totalNetPnl: round2(deals.reduce((s, d) => s + d.netPnl, 0)),
      profitFactor: summarizeDeals(deals).profitFactor,
    },
  };
}

function buildKlines(now, bars = 60) {
  const out = [];
  let close = 50000;
  for (let i = bars - 1; i >= 0; i -= 1) {
    const wave = Math.sin(i * 0.7) * 180;
    const open = round2(close);
    close = round2(50000 + wave + Math.cos(i * 0.23) * 90);
    const high = round2(Math.max(open, close) + 25);
    const low = round2(Math.min(open, close) - 25);
    out.push({ t: now - i * 900_000, o: String(open), h: String(high), l: String(low), c: String(close), v: "12.5" });
  }
  return out;
}

const SYMBOLS = ["BTCUSDT", "ETHUSDT", "SUIUSDT", "SOLUSDT", "XRPUSDT", "DOGEUSDT"];
const PRICES = { BTCUSDT: "50000", ETHUSDT: "3000", SUIUSDT: "4", SOLUSDT: "150", XRPUSDT: "2", DOGEUSDT: "0.3" };

/** Tüm sahte motor durumu. `now` verilirse zaman damgaları ondan türer. */
export function buildWorld({ now = Date.now() } = {}) {
  const bots = [
    makeBot({ id: BOT_IDS.suiGrid, name: "SUI Izgara", venue: "BYBIT", symbol: "SUIUSDT", kind: "SPOT_GRID", markPrice: "4", cash: "1000", equityNow: "1103.5", cumulativeFees: "4.5", stats: { phase: "Idle", deals_closed: 9, wins: 9, realized_gross: "108.00000000", realized_net: "103.5", cumulative_fees: "4.50000000" } }),
    // Marj erimesi: −310 / 500 = %62 → kartta "LİKİDASYONA YAKIN" + çözüm.
    makeBot({ id: BOT_IDS.btcDca, name: "BTC Merdiven", venue: "BYBIT", symbol: "BTCUSDT", kind: "DCA_LONG", leverage: "5", marginMode: true, cash: "2000", equityNow: "1690", imUsed: "500", unrealizedNow: "-310", markPrice: "84000", liqPrice: "70000", stopLossPct: "3", stats: { phase: "Running", position_qty: "0.1", avg_price: "86000", sl_price: "83420", tp_price: "86344", next_safety_price: "82000", next_safety_level: 2, entry_trigger_met: true } }),
    makeBot({ id: BOT_IDS.warn, name: "Deneme Bot", venue: "BYBIT", symbol: "ETHUSDT", kind: "FUTURES_DCA", leverage: "3", marginMode: true, cash: "2000", equityNow: "1880", imUsed: "800", unrealizedNow: "-120", markPrice: "3000", liqPrice: "2100", stopLossPct: "2", riskPolicy: POLICY_LOOSE, warnings: ALL_WARNINGS.map((w) => ({ ...w })), stats: { phase: "Running", position_qty: "0.2", avg_price: "3100", deals_closed: 2, losses: 2, realized_gross: "-121.00000000", realized_net: "-121" } }),
    // Bot adları durum etiketleriyle (Çalışıyor/Duraklatıldı/Durdu/Donduruldu) çakışmasın.
    makeBot({ id: BOT_IDS.paused, name: "SOL Botu", venue: "BINANCE", symbol: "SOLUSDT", kind: "DCA_SHORT", markPrice: "150", status: "PAUSED", stats: { phase: "Idle", deals_closed: 1, losses: 1, position_direction: -1, realized_gross: "-60.00000000", realized_net: "-60.5" } }),
    makeBot({ id: BOT_IDS.stopped, name: "XRP Botu", venue: "OKX", symbol: "XRPUSDT", kind: "FUTURES_GRID", leverage: "2", markPrice: "2", status: "STOPPED", stats: { phase: "Idle" } }),
    makeBot({ id: BOT_IDS.frozen, name: "HEDGE Botu", venue: "BYBIT", symbol: "BTCUSDT", kind: "HEDGE_DUAL", leverage: "2", marginMode: true, cash: "2000", equityNow: "2010", imUsed: "400", unrealizedNow: "10", markPrice: "50000", status: "FROZEN", kernelHalted: true, kernelHaltedReason: "MANUAL", stats: { phase: "Running", position_qty: "0.05" } }),
    makeBot({ id: BOT_IDS.zero, name: "Sıfır Bot", venue: "OKX", symbol: "DOGEUSDT", kind: "INFINITY_GRID", markPrice: "0.3", stats: { phase: "Idle" } }),
    makeBot({ id: BOT_IDS.suiDca, name: "sui-2", venue: "OKX", symbol: "SUIUSDT", kind: "DCA_LONG", markPrice: "4", cash: "500", equityNow: "500", stats: { phase: "Idle" } }),
  ];

  const deals = buildDeals(bots, now);
  const equityPoints = buildEquity(now, 30);

  return {
    now,
    bots,
    deals,
    health: {
      status: "ok",
      service: "dca-core",
      version: "3.0.0",
      uptime_s: 3600,
      gates: 8,
      math: "4096-bit rational (M01-M20)",
      venues: ["BYBIT", "BINANCE", "OKX"],
      readiness: { db: "ok", totalBots: bots.length, activeBots: bots.filter((b) => b.status === "RUNNING").length, lastTickMs: now - 2000, lastTickAgeS: 2, note: "" },
      executionEnvironments: { PAPER: "INTERNAL_PAPER", BYBIT: "BYBIT_DEMO", BINANCE: "BINANCE_TESTNET", OKX: "OKX_DEMO" },
    },
    maintenance: {
      mode: "NORMAL",
      quiet: true,
      simulated: false,
      checkedAt: now,
      note: "",
      venues: [
        { venue: "BYBIT", ok: true, ms: 180, serverTimeMs: now },
        { venue: "BINANCE", ok: true, ms: 240, serverTimeMs: now },
        { venue: "OKX", ok: true, ms: 210, serverTimeMs: now },
      ],
    },
    summary: {
      totalBots: bots.length,
      activeBots: bots.filter((b) => b.status === "RUNNING").length,
      activeDeals: 2,
      totalEquity: "12483.5",
      totalUnrealizedPnl: "-420",
      totalRealizedGross: "-133",
      totalFees: "10",
      totalFunding: "0",
      longExposure: "1.5",
      shortExposure: "0",
      engineUptimeS: 3600,
      allocation: [
        { symbol: "BTCUSDT", value: "3690", pct: 29.58 },
        { symbol: "ETHUSDT", value: "1880", pct: 15.06 },
      ],
    },
    fleetOverview: {
      ok: true,
      generatedAt: now,
      allocation: [
        { venue: "BYBIT", totalBots: 4, activeBots: 3, openPositions: 2, openNotionalUsd: "4250", unrealizedPnl: "-300", realizedPnl: "-12.5", allocatedEquityUsd: "6683.5", marginUtilizationPct: "17.96", grossLeverage: "0.64", apiRttMs: 180, failClosedState: "hat serbest" },
        { venue: "BINANCE", totalBots: 1, activeBots: 0, openPositions: 0, openNotionalUsd: "0", unrealizedPnl: "0", realizedPnl: "-60.5", allocatedEquityUsd: "2000", marginUtilizationPct: "0", grossLeverage: "0", apiRttMs: 240, failClosedState: "hat serbest" },
        { venue: "OKX", totalBots: 3, activeBots: 2, openPositions: 0, openNotionalUsd: "0", unrealizedPnl: "10", realizedPnl: "0", allocatedEquityUsd: "3000", marginUtilizationPct: "13.33", grossLeverage: "0.08", apiRttMs: 210, failClosedState: "hat serbest" },
      ],
      macro: { blackoutActive: false, blackoutLabel: null, nextEvent: { label: "FOMC", labelTr: "FOMC faiz kararı", t: new Date(now + 86_400_000).toISOString() } },
      notes: [],
      openDeals: [
        { id: `${BOT_IDS.btcDca}-deal-1`, botId: BOT_IDS.btcDca, botName: "BTC Merdiven", pair: "BTCUSDT", venue: "BYBIT", side: "LONG", qty: "0.1", avgPrice: "86000", markPrice: "84000", unrealized: "-310", safetyFilled: 1, maxSafety: 2 },
        { id: `${BOT_IDS.warn}-deal-1`, botId: BOT_IDS.warn, botName: "Deneme Bot", pair: "ETHUSDT", venue: "BYBIT", side: "LONG", qty: "0.2", avgPrice: "3100", markPrice: "3000", unrealized: "-120", safetyFilled: 0, maxSafety: 2 },
      ],
      portfolio: {
        totalBots: bots.length,
        activeBots: bots.filter((b) => b.status === "RUNNING").length,
        pausedBots: 1,
        stoppedBots: 1,
        openDeals: 2,
        navUsd: "12483.5",
        grossLeverage: "0.34",
        netLeverage: "0.34",
        unrealizedPnl: "-420",
        realizedPnlAllTime: "-78",
        realizedPnlAllTimePct: "-0.62",
        realizedPnl24h: null,
        realizedPnl24hPct: null,
        realizedPnl7d: null,
        realizedPnl7dPct: null,
        winRatePct: "75",
        profitFactor: "0.57",
      },
      sentiment: { fearGreed: { label: "Extreme Fear", value: 7 }, newsAggregate: { bullPct: 6, bearPct: 0, neutralPct: 14, mean: 0.085 } },
      tape: deals.slice(0, 4).map((d, i) => ({ ts: d.closedTs, venue: d.venue, botId: d.botId, botName: d.botName, pair: d.symbol, side: d.netPnl > 0 ? "Sell" : "Buy", price: PRICES[d.symbol], qty: "2", fee: "0.5", role: i % 2 ? "SAFETY" : "ENTRY" })),
    },
    killswitch: { engaged: false, at: 0, by: null, reason: null, auto: false },
    freeze: { frozen: false, at: 0, by: null, reason: null },
    bnb: { alert: false, source: "ABSTAIN", reason: "BINANCE anahtarı yok (abstain)", freeBnb: null, threshold: "0.05", at: now, cached: false, note: "" },
    blacklist: { blacklist: [] },
    forensics: {
      at: now,
      traces: [
        { traceId: `tr-${BOT_IDS.warn.slice(2)}-${now}`, botId: BOT_IDS.warn, kind: "FUTURES_DCA", symbol: "ETHUSDT", eventCount: 3, errorCount: 0, totalMs: 4, firstTs: now - 60_000, lastTs: now - 60_000 },
      ],
    },
    vaultKeys: { keys: [] },
    notifications: { telegram_configured: false, smtp_configured: false, webhook_configured: false },
    aiProviders: { providers: [{ id: "openai", label: "OpenAI", models: ["gpt-4o"], needsKey: true, note: "OpenAI API anahtarı gerekir.", defaultBaseUrl: "https://api.openai.com/v1" }] },
    pineScripts: { scripts: [] },
    markets: {
      cached: false,
      instruments: SYMBOLS.map((symbol) => ({ symbol, base: symbol.replace("USDT", ""), quote: "USDT", tick_size: "0.1", step_size: "0.0001", min_qty: "0.0001", min_notional: "1", max_leverage: "10", maker_fee_rate: "1/1000", taker_fee_rate: "1/1000" })),
    },
    tickers: { cached: false, tickers: SYMBOLS.map((symbol) => ({ symbol, last: PRICES[symbol], change_pct_24h: "0.2500", high_24h: PRICES[symbol], low_24h: PRICES[symbol], volume_24h: "1000", turnover_24h: "1000" })) },
    regime: { symbol: "BTCUSDT", regime: "NORMAL", bars: 300, blocksNewDeals: false, note: "Normal piyasa rejimi." },
    news: { symbol: "BTCUSDT", count: 0, bull: 0, bear: 0, neutral: 0, mean: 0, cached: false, note: "", sources: [], items: [], delisting: { active: false, headline: null, url: null } },
    equityPoints,
    dailyPnl: buildDailyPnl(deals, now),
    klines: buildKlines(now),
  };
}

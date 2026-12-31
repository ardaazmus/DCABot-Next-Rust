/* Sahte motor — Playwright route düzeyinde. Gerçek motora hiçbir istek gitmez.
 *
 * UIX inceleme 2026-12-08 (F1.10): UI regresyon testleri belirlenimci olmalı.
 * Bu sahte motor tarayıcıdan çıkan `/api/engine/*` isteklerini yakalar ve
 * tests/ui/fixtures.mjs'teki sentetik dünyayı yanıtlar.
 *
 * Güvenlik kuralı: GET dışı her istek reddedilir ve kayda geçer (418). Test
 * düzeneği tear-down'da kaydın boş olduğunu denetler; yani bir regresyon
 * testi yanlışlıkla gerçek bir motora baksa bile (sunucu canlıda açık olsa
 * bile route yakalama tarayıcı tarafında olduğundan istek hiç çıkmaz) yazma
 * olamaz. Yalnız tanınmayan uçlar 404 alır ve `log.unknown`'a düşer — yeni bir
 * uç eklenirse "tanınmayan uç yok" testi kırmızı olur, sahte motor bilerek
 * genişletilir. regression.spec.mjs ayrıca /api/engine* altındaki eşleşmeyen her
 * isteği engeller (log.blocked) — canlı motara giden yol bütünüyle kapalıdır.
 */
import { buildWorld, summarizeDeals } from "./fixtures.mjs";

const ENGINE_PREFIX = "/api/engine";
const STREAM_PATH = "/api/stream";

/** Salt-hesap uçları: POST ama durumsuz (routes_calc.rs: "saf matematik hesap
 *  uçları — state YOK"). Stüdyo açılırken merdiven denetimi için /api/calc/dca
 *  çağırır. Yalnız bu ikisi "yazma" sayılmaz (log.readOnlyPosts'a düşer);
 *  GET dışı her başka istek reddedilir ve log.mutations'a kaydedilir. */
const COMPUTE_POSTS = new Set(["/api/calc/dca", "/api/calc/grid"]);

/** Motorun hesap çekirdeğine benzer bir DCA merdiveni (yeterince gerçekçi, tam değil). */
function calcDca(body) {
  const anchor = Number.parseFloat(body?.anchor) || 50000;
  const base = Number.parseFloat(body?.base_order_size) || 200;
  const safety = Number.parseFloat(body?.safety_order_size) || 100;
  const levels = Number.isFinite(body?.max_safety_orders) ? body.max_safety_orders : 2;
  const step = Number.parseFloat(body?.step_scale) || 1.2;
  const deviation = (Number.parseFloat(body?.deviation_pct) || 0.5) / 100;
  const rows = [{ level: 0, price: String(anchor), qty: String(base / anchor), notional: String(base), cumDev: "0", cumDeviation: "0" }];
  let notional = safety;
  for (let level = 1; level <= levels; level += 1) {
    const price = anchor * (1 - deviation * level);
    rows.push({ level, price: price.toFixed(2), qty: (notional / price).toFixed(6), notional: notional.toFixed(2), cumDev: String(deviation * level), cumDeviation: String(deviation * level) });
    notional *= step;
  }
  const totalNotional = rows.reduce((s, r) => s + Number(r.notional), 0);
  const totalQty = rows.reduce((s, r) => s + Number(r.qty), 0);
  return {
    levels: rows,
    totalNotional: totalNotional.toFixed(2),
    totalQty: totalQty.toFixed(6),
    avgAllIn: (totalNotional / totalQty).toFixed(2),
    estimatedInitialMargin: String(base),
    estimatedFees: (totalNotional * 0.001).toFixed(4),
    liquidationPrice: null,
    m20: { viable: true, firstUnreachableLevel: null },
    plannedSafetyNotional: (totalNotional - base).toFixed(2),
  };
}

function calcGrid(body) {
  const lower = Number.parseFloat(body?.lower) || 40000;
  const upper = Number.parseFloat(body?.upper) || 60000;
  const levels = Number.isFinite(body?.levels) ? body.levels : 10;
  const perLevel = Number.parseFloat(body?.notional_per_level) || 100;
  const mesh = Array.from({ length: levels }, (_, i) => (lower + ((upper - lower) * i) / Math.max(levels - 1, 1)).toFixed(2));
  return { mesh, feeBreakerPass: true, gMin: "0.100000", totalInvested: (levels * perLevel).toFixed(2) };
}

/** Kullanıcı eylemiyle çağrılan GET uçları (mount'ta değil); sahte karşılıkları aşağıda. */
function orderbook(world, params) {
  const symbol = (params.get("symbol") ?? "BTCUSDT").toUpperCase();
  const price = Number(world.tickers.tickers.find((t) => t.symbol === symbol)?.last ?? 50000);
  const levels = (side) =>
    Array.from({ length: 8 }, (_, i) => ({
      price: (price + (side === "asks" ? 1 : -1) * (i + 1) * 0.5).toFixed(1),
      qty: (2 + i * 0.75).toFixed(3),
    }));
  return {
    symbol,
    bids: levels("bids"),
    asks: levels("asks"),
    bestBid: (price - 0.5).toFixed(1),
    bestAsk: (price + 0.5).toFixed(1),
    spreadBps: "0.01",
    imbalance: "0.12",
    ts: world.now,
    note: "",
  };
}

function futuresState(world, params) {
  const symbol = (params.get("symbol") ?? "BTCUSDT").toUpperCase();
  const venue = params.get("venue") ?? "BYBIT";
  return {
    symbol,
    venue,
    maxLeverage: "10",
    tickSize: "0.1",
    minNotional: "1",
    live: { supported: false, note: "Kağıt ortam: borsa pozisyonu yok." },
    note: "",
  };
}

function klines(world, params) {
  const limit = Math.min(Number(params.get("limit")) || 200, 1000);
  return { bars: world.klines.slice(-limit), cached: false };
}

function deals(world, params) {
  const q = (params.get("q") ?? "").trim().toLowerCase();
  const date = (params.get("date") ?? "").trim();
  const botId = (params.get("bot_id") ?? "").trim();
  const symbol = (params.get("symbol") ?? "").trim().toUpperCase();
  const days = Number(params.get("days"));
  const cutoff = Number.isFinite(days) && days > 0 ? Date.now() - Math.min(days, 3650) * 86_400_000 : null;
  let rows = world.deals;
  if (cutoff != null) rows = rows.filter((d) => d.closedTs >= cutoff);
  if (date) rows = rows.filter((d) => d.date === date);
  if (botId) rows = rows.filter((d) => d.botId === botId);
  if (symbol) rows = rows.filter((d) => d.symbol === symbol);
  if (q) rows = rows.filter((d) => [d.botName, d.symbol, d.botId].some((f) => f.toLowerCase().includes(q)));
  const limit = Math.min(Number(params.get("limit")) || 200, 1000);
  return { deals: rows.slice(0, limit), total: rows.length, summary: summarizeDeals(rows) };
}

function equity(world, params) {
  const days = Math.min(Math.max(Number(params.get("days")) || 30, 1), 30);
  const points = world.equityPoints.slice(-(days * 24) - 1);
  return { days, points, total: points.length };
}

function dailyPnl(world, params) {
  const days = Math.min(Math.max(Number(params.get("days")) || 14, 1), world.dailyPnl.days.length);
  return { ...world.dailyPnl, days: world.dailyPnl.days.slice(-days) };
}

export function createMockEngine(options = {}) {
  const world = buildWorld(options);
  const log = { mutations: [], unknown: [], gets: [], blocked: [], readOnlyPosts: [] };

  const json = (route, status, value) =>
    route.fulfill({ status, contentType: "application/json", body: JSON.stringify(value) });

  const botById = (id) => world.bots.find((b) => b.id === id);

  /** Bot listesi satırı + detay alanı (ladder). Detay uçları /api/bots/{id}... altındadır. */
  function botRoute(id, suffix) {
    const bot = botById(id);
    if (!bot) return null;
    if (suffix === "" || suffix === "/") {
      return { ...bot, ladder: bot.marginMode ? [{ level: 1, price: "50000", qty: "0.05", notional: "2500", cumDev: "1/200" }] : [] };
    }
    if (suffix === "/fills") {
      const fills = world.deals
        .filter((d) => d.botId === id)
        .slice(0, 5)
        .map((d, i) => ({
          ts: d.closedTs - 60_000,
          side: i % 2 ? "Sell" : "Buy",
          role: i % 2 ? "TAKE_PROFIT" : "ENTRY",
          kind: i % 2 ? "TakeProfit" : "Add",
          price: world.tickers.tickers.find((t) => t.symbol === d.symbol)?.last ?? "1",
          qty: "2",
          fee: "0.5",
          feeRole: "MAKER",
          fillModel: "RestingTouch",
          orderId: `${id}-ORDER-${i}`,
          fillKey: `${id}-fill-${i}`,
        }));
      return { fills };
    }
    if (suffix === "/events") {
      return {
        events: [
          { ts: world.now - 60_000, level: "INFO", gate: "RISK", message: "Risk Motoru: politika denetimi geçti.", traceId: `tr-${id.slice(2)}-${world.now}` },
          { ts: world.now - 120_000, level: "INFO", gate: "SESSION", message: "Seans açık: emir üretimine izin verildi.", traceId: `tr-${id.slice(2)}-${world.now - 60_000}` },
        ],
      };
    }
    if (suffix === "/grid") {
      return { id, kind: bot.kind, bootstrapped: bot.kind.includes("GRID"), mesh: bot.kind.includes("GRID") ? ["50000", "50500", "51000"] : [], armed: bot.kind.includes("GRID") ? [true, false, true] : [], levels: bot.kind.includes("GRID") ? 3 : 0, note: "" };
    }
    return null;
  }

  async function handle(route) {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.startsWith(ENGINE_PREFIX) ? url.pathname.slice(ENGINE_PREFIX.length) : url.pathname;
    const method = request.method();

    // SSE akışı: yanıt verilmez, bağlantı askıda kalır (gerçek akışa bağlanmaz).
    if (path === STREAM_PATH) return;

    if (method !== "GET") {
      if (COMPUTE_POSTS.has(path)) {
        log.readOnlyPosts.push(`${method} ${path}`);
        let body = null;
        try {
          body = request.postDataJSON();
        } catch {
          body = null;
        }
        return json(route, 200, path === "/api/calc/dca" ? calcDca(body) : calcGrid(body));
      }
      log.mutations.push(`${method} ${path}`);
      return json(route, 418, { error: `sahte motor: yazma isteği reddedildi (${method} ${path})` });
    }

    log.gets.push(path);

    const botMatch = /^\/api\/bots\/([^/]+)(\/.*)?$/.exec(path);
    if (botMatch) {
      const body = botRoute(decodeURIComponent(botMatch[1]), botMatch[2] ?? "");
      return body ? json(route, 200, body) : json(route, 404, { error: `sahte motor: tanınmayan uç ${path}` });
    }

    const params = url.searchParams;
    switch (path) {
      case "/api/health":
        return world.healthOff ? json(route, 503, { error: "motor kapalı (sahte)" }) : json(route, 200, world.health);
      case "/api/system/maintenance":
        return json(route, 200, world.maintenance);
      case "/api/summary":
        return json(route, 200, world.summary);
      case "/api/fleet/overview":
        return json(route, 200, world.fleetOverview);
      case "/api/bots":
        return json(route, 200, { bots: world.bots });
      case "/api/deals":
        return json(route, 200, deals(world, params));
      case "/api/equity":
        return json(route, 200, equity(world, params));
      case "/api/daily-pnl":
        return json(route, 200, dailyPnl(world, params));
      case "/api/live/bnb":
        return json(route, 200, world.bnb);
      case "/api/live/killswitch":
        return json(route, 200, world.killswitch);
      case "/api/live/freeze":
        return json(route, 200, world.freeze);
      case "/api/live/futures-state":
        return json(route, 200, futuresState(world, params));
      case "/api/blacklist":
        return json(route, 200, world.blacklist);
      case "/api/events/forensics":
        return json(route, 200, world.forensics);
      case "/api/vault/keys":
        return json(route, 200, world.vaultKeys);
      case "/api/notifications/config":
        return json(route, 200, world.notifications);
      case "/api/ai/providers":
        return json(route, 200, world.aiProviders);
      case "/api/pine/scripts":
        return json(route, 200, world.pineScripts);
      case "/api/markets":
        return json(route, 200, world.markets);
      case "/api/tickers":
        return json(route, 200, world.tickers);
      case "/api/klines":
        return json(route, 200, klines(world, params));
      case "/api/orderbook":
        return json(route, 200, orderbook(world, params));
      case "/api/analysis/regime":
        return json(route, 200, { ...world.regime, symbol: (params.get("symbol") ?? "BTCUSDT").toUpperCase() });
      case "/api/market/news":
        return json(route, 200, { ...world.news, symbol: (params.get("symbol") ?? "BTCUSDT").toUpperCase() });
      default:
        if (!log.unknown.includes(path)) log.unknown.push(path);
        return json(route, 404, { error: `sahte motor: tanınmayan uç ${path}` });
    }
  }

  return { world, log, handle };
}

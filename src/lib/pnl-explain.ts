/* "Neden" satırı — kâr/zarar özetinin tek cümlelik, veriye dayalı açıklaması.
 *
 * UIX inceleme 2026-12-08 (F1.7): defterin özet satırı "Kazanma: %89.83
 * (159W / 18L)" yanında "Net Kâr: −$2,630.22 · PF 0.16" gösteriyordu. İkisi yan
 * yana çelişkili görünüyordu ve nedenini kullanıcı kendi hesaplamak zorundaydı.
 * Bu işlev yalnız özetin kendisinden (motor /api/deals → summary) yola çıkar ve
 * gördüğü sayıları cümleye koyar, böylece kullanıcı doğrulayabilir. Tahmin yok:
 * açıklanamayan durumda hiçbir şey söylemez (null).
 *
 * Cümleler sayıya ek alan Türkçe eklerden kaçınur ("%89.8'i" yerine
 * "%89.8 olduğu hâlde"): ek uyumu sayının okunuşuna bağlıdır ve kolay bozulur.
 */
import { fmtUsd, fmtUsdSigned } from "@/lib/format";

/** Motor /api/deals özetinin bu işlevin okuyan bölümü (alanlar eski motorda eksik olabilir). */
export interface PnlBreakdownSummary {
  totalNetPnl: number | null | undefined;
  totalGrossPnl?: number | null;
  totalFees?: number | null;
  totalFunding?: number | null;
  wins?: number | null;
  losses?: number | null;
  winRate?: number | null;
  profitFactor?: number | null;
  avgWin?: number | null;
  avgLoss?: number | null;
}

export type PnlExplanationKind = "costs" | "loss-despite-wins" | "profit-despite-losses";

export interface PnlExplanation {
  kind: PnlExplanationKind;
  /** Kullanıcıya gösterilecek tek cümle. */
  text: string;
  /** "Zararlı işlemleri göster" eylemi bu açıklama için anlamlı mı. */
  showLosses: boolean;
}

const isNum = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** 89.83 → "89.8", 100 → "100" (ondalık nokta: motor girişleriyle aynı gösterim). */
function fmtRate(pct: number): string {
  const rounded = Math.round(pct * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** Kat sayısı: 3.416 → "3.4", 55.2 → "55", 1234 → "1,234". Cümlede "kat" sözü gelir. */
function fmtFold(value: number): string {
  const shown = value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  return shown.toLocaleString("en-US");
}

interface Averages {
  avgWin: number;
  avgLoss: number;
  /** Değerler motordan doğrudan gelmedi; PF'den türetildi (eski motor). */
  approx: boolean;
}

/**
 * Ortalama kâr / ortalama zarar. Motor gönderdiyse aynen; eski motorda alan
 * yoktur, o zaman iki özdeşlikten yaklaşık türetilir:
 *   net = brüt kâr − brüt zarar   ve   PF = brüt kâr / brüt zarar
 */
function resolveAverages(summary: PnlBreakdownSummary, wins: number, losses: number): Averages | null {
  if (isNum(summary.avgWin) && isNum(summary.avgLoss)) {
    return { avgWin: summary.avgWin, avgLoss: summary.avgLoss, approx: false };
  }
  const pf = summary.profitFactor;
  const net = summary.totalNetPnl;
  if (!isNum(pf) || pf <= 0 || pf >= 99.99 || Math.abs(pf - 1) < 1e-9 || !isNum(net) || wins === 0 || losses === 0) {
    return null;
  }
  // net = brüt zarar × (PF − 1)  →  brüt zarar = net / (PF − 1); işaretler kendiliğinden düzelir
  // (PF<1 ve net<0 ya da PF>1 ve net>0 için pozitif; tutarsız girdide aşağıda elenir).
  const grossLoss = net / (pf - 1);
  const grossProfit = pf * grossLoss;
  if (!(grossLoss > 0) || !(grossProfit > 0)) return null;
  return { avgWin: grossProfit / wins, avgLoss: grossLoss / losses, approx: true };
}

export function explainPnl(summary: PnlBreakdownSummary | null | undefined): PnlExplanation | null {
  if (!summary) return null;
  const net = summary.totalNetPnl;
  if (!isNum(net) || net === 0) return null;
  const wins = summary.wins ?? 0;
  const losses = summary.losses ?? 0;
  if (wins + losses === 0) return null;
  const winRate = isNum(summary.winRate) ? summary.winRate : (wins / (wins + losses)) * 100;

  // 1) Brüt kârlı, net zararlı: komisyon + funding işlemlerin kârını aştı.
  const gross = summary.totalGrossPnl;
  const fees = summary.totalFees;
  const funding = summary.totalFunding;
  if (net < 0 && isNum(gross) && gross > 0 && isNum(fees) && isNum(funding) && fees + funding > 0) {
    return {
      kind: "costs",
      text: `İşlemler brütte kârlıydı (${fmtUsdSigned(gross)}); komisyon ve funding maliyeti (${fmtUsd(fees + funding)}) bu kârı aşıp sonucu zarara çevirdi.`,
      showLosses: false,
    };
  }

  // 2) Kazanma oranı ile sonuç ters yönde: işlem büyüklükleri asimetrik.
  const averages = resolveAverages(summary, wins, losses);
  const detail = averages ? `ort. kâr ${averages.approx ? "≈" : ""}${fmtUsdSigned(averages.avgWin)} · ort. zarar ${averages.approx ? "≈" : ""}${fmtUsdSigned(-averages.avgLoss)}` : null;

  if (net < 0 && winRate >= 50) {
    const multiple = averages && averages.avgWin > 0 ? averages.avgLoss / averages.avgWin : null;
    return {
      kind: "loss-despite-wins",
      text: multiple && multiple > 1
        ? `Kazanma oranı %${fmtRate(winRate)} olduğu hâlde toplam zarardasın: ortalama bir zararlı işlem, bir kârlı işlemin kazandırdığının ${fmtFold(multiple)} katını götürüyor (${detail}).`
        : `Kazanma oranı %${fmtRate(winRate)} olduğu hâlde toplam zarardasın: zararlı işlemler kârlılardan büyük.`,
      showLosses: true,
    };
  }
  if (net > 0 && winRate < 50) {
    const multiple = averages && averages.avgLoss > 0 ? averages.avgWin / averages.avgLoss : null;
    return {
      kind: "profit-despite-losses",
      text: multiple && multiple > 1
        ? `Kazanma oranı %${fmtRate(winRate)} olduğu hâlde kârdasın: ortalama bir kârlı işlem, bir zararlı işlemin kaybettirdiğinin ${fmtFold(multiple)} katını kazandırıyor (${detail}).`
        : `Kazanma oranı %${fmtRate(winRate)} olduğu hâlde kârdasın: kârlı işlemler zararlılardan büyük.`,
      showLosses: false,
    };
  }
  // Oran ile sonuç aynı yönde: açıklanacak bir çelişki yok.
  return null;
}

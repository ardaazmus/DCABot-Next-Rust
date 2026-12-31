/* Alt çubuk borsa durumu — saf hesap (src/app/page.tsx alt çubuğu kullanır).
 *
 * Neden var: eski gösterge "BYBIT BAĞLI" yazısını sabit basıyor, noktayı ise
 * `health.venues` listesinde "BYBIT" geçmesine göre yakıyordu. O liste motorun
 * DESTEKLEDİĞİ borsaların sabit listesidir ([BYBIT, BINANCE, OKX]) — bağlantı
 * hakkında hiçbir şey söylemez. Yani motor açıkken rozet hangi borsa
 * erişilemez olursa olsun yeşildi ve yalnız bir borsanın adını taşıyordu.
 * Gerçek durum /api/maintenance yoklamasındadır (borsa başına ok / hata);
 * bu fonksiyon onu tek satırlık dürüst bir özete indirger.
 */
import type { MaintenanceVenue } from "@/lib/engine-types";

export type VenueState = "ok" | "fail" | "unknown";

export interface VenueFootprintItem {
  venue: string;
  state: VenueState;
  /** Gecikme ya da hata metni; nokta üzerine gelindiğinde görünür. */
  detail: string | null;
}

export interface VenueFootprint {
  tone: "ok" | "warn" | "down";
  /** Tek satırlık özet, ör. "BYBIT · BINANCE BAĞLI · OKX ERİŞİLEMİYOR". */
  label: string;
  items: ReadonlyArray<VenueFootprintItem>;
}

export function venueFootprint(input: {
  online: boolean;
  /** Motorun desteklediği borsalar (health.venues) — yoklama gelene dek ad listesi. */
  supported: ReadonlyArray<string> | null | undefined;
  /** /api/maintenance yoklaması; henüz yoksa null. */
  probes: ReadonlyArray<MaintenanceVenue> | null | undefined;
}): VenueFootprint {
  if (!input.online) return { tone: "down", label: "MOTOR ÇEVRİMDIŞI", items: [] };

  const items: VenueFootprintItem[] = [];
  for (const probe of input.probes ?? []) {
    // Aynı borsa iki kez gelirse ilk yoklama kazanır; adsız kayıt yok sayılır.
    if (!probe?.venue || items.some((item) => item.venue === probe.venue)) continue;
    items.push({
      venue: probe.venue,
      state: probe.ok ? "ok" : "fail",
      detail: probe.ok
        ? probe.ms != null
          ? `${probe.ms} ms`
          : null
        : probe.error?.trim() || "erişilemiyor",
    });
  }
  if (items.length === 0) {
    return {
      tone: "warn",
      label: "BORSALAR YOKLANIYOR",
      items: [...new Set(input.supported ?? [])].map((venue) => ({ venue, state: "unknown", detail: null })),
    };
  }

  const up = items.filter((item) => item.state === "ok").map((item) => item.venue);
  const down = items.filter((item) => item.state === "fail").map((item) => item.venue);
  if (down.length === 0) return { tone: "ok", label: `${up.join(" · ")} BAĞLI`, items };

  const parts: string[] = [];
  if (up.length) parts.push(`${up.join(" · ")} BAĞLI`);
  parts.push(`${down.join(" · ")} ERİŞİLEMİYOR`);
  // Bir kısmı bağlıysa uyarı, hiçbiri bağlı değilse arıza.
  return { tone: up.length ? "warn" : "down", label: parts.join(" · "), items };
}

/** Nokta üzerine gelince görünen açıklama; her şey yolundaysa boş. */
export function venueFootprintTitle(footprint: VenueFootprint): string | undefined {
  const notes = footprint.items
    .filter((item) => item.state === "fail" && item.detail)
    .map((item) => `${item.venue}: ${item.detail}`);
  return notes.length ? notes.join(" · ") : undefined;
}

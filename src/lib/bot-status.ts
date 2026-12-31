/* Bot durumu: motor kodu → insan dili etiketi.
 *
 * UIX inceleme 2026-12-08 (F1.8): rozetler motor kodunu ("RUNNING", "PAUSED")
 * İngilizce ve büyük harf basıyordu; arayüzün geri kalanı Türkçe. Etiket tek
 * yerde durur, ham kod ipucunda (title) kalır — günlük/ayrıştırıcı eşlemesi
 * yapanlar için kayıp yok.
 *
 * Etiketler bilerek noktalı "i" içermiyor: rozetteki CSS `uppercase` belgenin
 * diline (lang="tr") göre çalışır; bu dört sözcükte yanlış yöne çevrilecek
 * harf yoktur (tests/bot-status.test.mjs bunu bekçi altında tutar).
 */
export type KnownBotStatus = "RUNNING" | "PAUSED" | "STOPPED" | "FROZEN";

export const BOT_STATUS_LABELS: Record<KnownBotStatus, string> = {
  RUNNING: "Çalışıyor",
  PAUSED: "Duraklatıldı",
  STOPPED: "Durdu",
  FROZEN: "Donduruldu",
};

/** Tanınmayan durum kodu olduğu gibi döner (yeni bir motor durumu etiketsiz kalmaz). */
export function botStatusLabel(status: string): string {
  return (BOT_STATUS_LABELS as Record<string, string>)[status] ?? status;
}

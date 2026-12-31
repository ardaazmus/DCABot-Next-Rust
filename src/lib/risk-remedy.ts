/* Uyarı → çözüm yolu.
 *
 * UIX inceleme 2026-12-08 (F1.7): Risk Motoru uyarıları neyin yanlış olduğunu
 * söylüyordu ama ne yapılacağını söylemiyordu. Bu tablo motorun ürettiği her
 * uyarı koduna tek cümlelik bir çözüm ve bunun nerede uygulanabildiğini verir.
 *
 * Dürüstlük kuralı — mevcut bir botta sonradan değiştirilebilen tek parametre
 * stop yüzdesidir (Stüdyo → Ayarlar). Koruma politikaları (seans, açılış
 * tamponu, gap, makro kara penceresi, günlük devre kesici, dolum modeli,
 * eşzamanlı güvenlik emri) bot KURULURKEN sabitlenir: motorun mevcut bir botun
 * politikasını değiştiren yolu yoktur, arayüzde de düzenleyici yoktur. Bu
 * yüzden o uyarılar için çözüm "ayarları aç" değil, "doğru politikayla yeni
 * bot kur"dur. Öneriler seçenek olarak yazılır; hiçbir şey otomatik uygulanmaz.
 */
export type RemedyRoute = "stop-loss" | "new-bot";

export interface WarningRemedy {
  /** Tek cümlelik çözüm önerisi. */
  action: string;
  /** "stop-loss": Stüdyo → Ayarlar'da düzeltilebilir. "new-bot": yalnız yeni kurulumda düzelir. */
  route: RemedyRoute;
  /** Yolun düğme yazısı. */
  button: string;
}

const NEW_BOT = "Yeni bot kur";

const REMEDIES: Record<string, WarningRemedy> = {
  M20_SL_CONFLICT: {
    action: "Stop mesafesini merdivenin toplam sapmasından geniş yapın ya da güvenlik kademesini daraltın.",
    route: "stop-loss",
    button: "Stop'u düzenle",
  },
  NEGATIVE_FEE_MARGIN: {
    action: "Izgara adımını, bir alış-satış turunun komisyon toplamının üstüne çıkarın.",
    route: "new-bot",
    button: NEW_BOT,
  },
  M02_FEE_GUARD: {
    action: "Hedef kârı, tur maliyetinin (giriş + çıkış komisyonu + funding) üstüne çıkarın.",
    route: "new-bot",
    button: NEW_BOT,
  },
  M03_STRESS_COLLATERAL: {
    action: "Başlangıç sermayesini artırın ya da merdiveni/kaldıracı küçültün; eksik kademeler şok anında bekletilir.",
    route: "new-bot",
    button: NEW_BOT,
  },
  OPENING_SALVO_DISABLED: {
    action: "Açılış tamponunu açın: ilk saniyelerdeki sahte hareketlerde alım yapılmaz.",
    route: "new-bot",
    button: NEW_BOT,
  },
  SESSION_OVERRIDE: {
    action: "Seans dışı işlem iznini kapatın ya da seansı 7/24 seçin.",
    route: "new-bot",
    button: NEW_BOT,
  },
  MACRO_OVERRIDE: {
    action: "Makro kara penceresini açın: FOMC/TÜFE anında yeni emir açılmaz.",
    route: "new-bot",
    button: NEW_BOT,
  },
  GAP_CONSOLIDATION_OFF: {
    action: "Gap konsolidasyonunu açın: atlanan seviyeler tek dolumda birleşir.",
    route: "new-bot",
    button: NEW_BOT,
  },
  MULTI_SAFETY_RISK: {
    action: "Aynı anda bekleyen güvenlik emri sayısını teke indirin.",
    route: "new-bot",
    button: NEW_BOT,
  },
  DD_BREAKER_OFF: {
    action: "Günlük zarar devre kesiciye bir sınır koyun (ör. %2).",
    route: "new-bot",
    button: NEW_BOT,
  },
  OPTIMISTIC_FILL: {
    action: "Dolum modelini gerçekçi moda alın.",
    route: "new-bot",
    button: NEW_BOT,
  },
};

/** Tanınmayan koda çözüm uydurulmaz (null). */
export function warningRemedy(code: string): WarningRemedy | null {
  return Object.prototype.hasOwnProperty.call(REMEDIES, code) ? REMEDIES[code] : null;
}

/** Tablodaki kodlar; testler motorun ürettiği her kodun burada olduğunu denetler. */
export const REMEDY_CODES: readonly string[] = Object.freeze(Object.keys(REMEDIES));

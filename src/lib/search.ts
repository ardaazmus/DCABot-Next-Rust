/* Arama katlaması — yerel (locale) ayarından bağımsız ve Türkçe-duyarsız.
 *
 * Neden var: Filo araması `toLocaleLowerCase("tr")` kullanıyordu. Türkçe
 * kuralında büyük "I" noktasız "ı" olur; "SUIUSDT" sembolü "sui" yazılarak
 * bulunamıyordu (kayıt "suıusdt" katlanırken sorgu "sui" kalıyordu).
 * Bilgi Merkezi aynı tuzaı daha önce yerel bir katlamayla çözmüştü; tek
 * uygulama artık burada durur, iki görünüm de bunu kullanır.
 *
 * Kural: arama eşleştirmesinde `toLocaleLowerCase("tr")` ASLA kullanılmaz;
 * kayıt ve sorgu aynı `foldSearch`'ten geçer. (Sıralama bu kuralın dışında
 * kalır: `localeCompare(…, "tr")` orada doğru davranıştır, dokunulmaz.)
 *
 * Katlama (her karakter için bağımsız, çıktı kendi üzerine idempotent):
 *   - küçük harf: `toLowerCase` (yerelden bağımsız)
 *   - I / ı / İ / i → i   (noktalı-noktasız ayrımı kalkar)
 *   - ş→s, ğ→g, ü→u, ö→o, ç→c
 *   - ς→σ (sözcük sonu sigma: `toLowerCase` sonucu bağlama göre değişir)
 */

export function foldSearch(value: string): string {
  return value
    .toLowerCase()
    // Sıra önemli: önce ı→i, sonra "i"+nokta→i. Tersi sırayda "ı̇" (ı + U+0307)
    // önce "i̇" olur ve nokta kuralı daha önce geçtiği için kalırdı; çıktı
    // ikinci katlamada değişirdi (idempotentlik bozulurdu).
    .replace(/ı/g, "i")
    // "İ".toLowerCase() iki kod noktası verir: "i" + U+0307 (üstte nokta).
    // Ardışık noktaların hepsi alınır ("İ" + ayrı bir nokta → tek "i").
    .replace(/i\u0307+/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/ς/g, "σ");
}

/**
 * Alanların herhangi birinde sorgu geçiyorsa true. Sorgu boş (ya da yalnız
 * boşluk) ise her kayıt eşleşir; `null`/`undefined` alanlar "yok" sayılır.
 */
export function searchMatches(
  query: string,
  fields: ReadonlyArray<string | null | undefined>,
): boolean {
  const needle = foldSearch(query.trim());
  if (!needle) return true;
  return fields.some((field) => field != null && foldSearch(field).includes(needle));
}

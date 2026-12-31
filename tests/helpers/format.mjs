// Testler için src/lib/format.ts'nin birebir aynısı (data: URL'sinden yüklenir).
// Modülün kendisi değişirse testler de aynı kaynağı okur — kopya yok.
export const { fmtUsd, fmtUsdSigned } = await (async () => {
  const { loadTs } = await import("./load-ts.mjs");
  return loadTs("src/lib/format.ts");
})();

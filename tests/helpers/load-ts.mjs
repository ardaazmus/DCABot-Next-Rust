// Saf TS modülünü (göreli ve "@/" içe aktarımlarıyla) testte yüklenebilir yapar.
// Harici servis yok: kaynak anında derlenir, içe aktarımlar data: URL'sine çevrilir.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const cache = new Map();

function resolveSource(file) {
  if (existsSync(file)) return file;
  if (!path.extname(file) && existsSync(`${file}.ts`)) return `${file}.ts`;
  throw new Error(`kaynak bulunamadı: ${file}`);
}

function toDataUrl(file) {
  const source = resolveSource(file);
  if (cache.has(source)) return cache.get(source);
  let out = ts.transpileModule(readFileSync(source, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  cache.set(source, "döngüsel");
  out = out.replace(/from\s+(["'])([^"']+)\1/g, (_match, _quote, specifier) => {
    if (specifier.startsWith("@/")) return `from ${JSON.stringify(toDataUrl(path.join(ROOT, "src", specifier.slice(2))))}`;
    if (specifier.startsWith(".")) return `from ${JSON.stringify(toDataUrl(path.resolve(path.dirname(source), specifier)))}`;
    return `from ${JSON.stringify(specifier)}`;
  });
  const url = `data:text/javascript;base64,${Buffer.from(out).toString("base64")}`;
  cache.set(source, url);
  return url;
}

/** Proje köküne göre yol: loadTs("src/lib/pnl-explain.ts"). */
export function loadTs(relPathFromProjectRoot) {
  return import(toDataUrl(path.resolve(ROOT, relPathFromProjectRoot)));
}

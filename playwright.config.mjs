// @ts-check
/** Playwright — duman (canlı motor) + belirlenimci UI regresyon (sahte motor).
 *
 * Projeler:
 *  - smoke              tests/playwright-smoke.mjs — gerçek motor + UI ister,
 *                       salt-okunur gezi (npm run test:e2e:live)
 *  - regression-desktop tests/ui/*.spec.mjs — sahte motor, 1440×900
 *  - regression-mobile  tests/ui/*.spec.mjs — sahte motor, 390×844 dokunmatik
 *                       (ikisi birden: npm run test:e2e)
 *
 * Regresyon testleri motora ihtiyaç duymaz: /api/engine/* istekleri tarayıcıda
 * yakalanır (tests/ui/mock-engine.mjs). UI sunucusu ayakta değilse başlatılır.
 */
import { defineConfig } from "@playwright/test";

const REGRESSION_TEST_MATCH = /ui[\\/].*\.spec\.mjs$/;

export default defineConfig({
  testDir: "./tests",
  // Dev sunucusu ilk istekte sayfayi yeniden derler (sandbox cpus:1 → ~60sn);
  // timeout bunu kapsamali.
  timeout: 150_000,
  retries: 0,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3000",
    headless: true,
    viewport: { width: 1440, height: 900 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    // Yerelde tarayıcı indirmediyseniz kurulu Chrome/Edge kullanın:
    //   PW_CHANNEL=chrome npm run test:e2e
    // (CI `npx playwright install chromium` ile kendi Chromium'unu kurar.)
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
  projects: [
    { name: "smoke", testMatch: "playwright-smoke.mjs" },
    { name: "regression-desktop", testMatch: REGRESSION_TEST_MATCH },
    {
      name: "regression-mobile",
      testMatch: REGRESSION_TEST_MATCH,
      use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    },
    {
      name: "regression-mobile-narrow",
      testMatch: REGRESSION_TEST_MATCH,
      grep: /yatay taşma/,
      use: { viewport: { width: 320, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    },
    {
      name: "regression-mobile-tablet",
      testMatch: REGRESSION_TEST_MATCH,
      grep: /yatay taşma/,
      use: { viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    },
  ],
  // UI sunucusu: yerelde açıksa onu kullanır, CI'da (sunucu yokken) başlatır.
  // Sahte motorlu testler için gerçek motor gerekmez; duman testleri için gerekir.
  ...(process.env.PW_NO_WEBSERVER
    ? {}
    : {
        webServer: {
          // Hostname, baseURL (127.0.0.1) ile aynı olmalı: Next 16 yalnız localhost
          // ve başlatıldığı hostname'e izin verir; hostname'siz başlınca 127.0.0.1'den
          // gelen HMR/dev kaynak istekleri cross-origin sayılıp engellenir ve yerelde
          // açık sunucu yokken (sunucuyu Playwright başlatınca) testler zaman aşımına düşer.
          command: "npx next dev -p 3000 --webpack --hostname 127.0.0.1",
          url: "http://127.0.0.1:3000/",
          reuseExistingServer: !process.env.CI,
          timeout: 240_000,
        },
      }),
  reporter: [["list"]],
});

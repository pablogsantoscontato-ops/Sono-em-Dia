import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';

// Variáveis de teste (.env.test, fora do Git) e do app (.env).
for (const arq of ['.env', '.env.test']) {
  if (!fs.existsSync(arq)) continue;
  for (const l of fs.readFileSync(arq, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=([^#]*)/.exec(l.trim());
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}

const comum = { locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' };
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 2,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', ...comum },
  webServer: { command: 'npx vite build && npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 120_000 },
  projects: [
    // Fluxos de conta e dados: uma vez, no desktop.
    { name: 'fluxos', testMatch: /(auth|dados|isolamento|graficos|preferencias)\.spec\.js/, grepInvert: /alterar senha/, use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
    // Troca a senha da conta B: roda sozinho, depois dos outros fluxos (senão os testes que entram com B falham no meio).
    { name: 'senha', testMatch: /auth\.spec\.js/, grep: /alterar senha/, dependencies: ['fluxos'], use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
    // Noite + cochilo no mesmo dia (conta A): depois dos fluxos, para não mexer na conta A enquanto eles contam registros.
    { name: 'cochilo', testMatch: /cochilo\.spec\.js/, dependencies: ['fluxos'], use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
    // Layout, temas e contraste em vários aparelhos (emulação no Chromium).
    { name: 'desktop-windows-1920', testMatch: /layout\.spec\.js/, use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 }, userAgent: devices['Desktop Chrome'].userAgent } },
    { name: 'notebook-1366', testMatch: /layout\.spec\.js/, use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
    { name: 'tablet-ipad-retrato', testMatch: /layout\.spec\.js/, use: { ...devices['iPad (gen 7)'], defaultBrowserType: 'chromium' } },
    { name: 'tablet-ipad-paisagem', testMatch: /layout\.spec\.js/, use: { ...devices['iPad (gen 7) landscape'], defaultBrowserType: 'chromium' } },
    { name: 'android-pixel-7', testMatch: /layout\.spec\.js/, use: { ...devices['Pixel 7'] } },
    { name: 'android-galaxy-s9', testMatch: /layout\.spec\.js/, use: { ...devices['Galaxy S9+'] } },
    { name: 'iphone-14', testMatch: /layout\.spec\.js/, use: { ...devices['iPhone 14'], defaultBrowserType: 'chromium' } },
    { name: 'iphone-se', testMatch: /layout\.spec\.js/, use: { ...devices['iPhone SE'], defaultBrowserType: 'chromium' } },
  ],
});

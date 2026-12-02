import { defineConfig, devices } from '@playwright/test';

// Width-dependent tests are tagged @width and run at 375 and 1280. Every other browser test runs at
// 375 only (docs/TDD.md, Test plan).
const browsers = [
  ['chromium', devices['Desktop Chrome']],
  ['firefox', devices['Desktop Firefox']],
  ['webkit', devices['Desktop Safari']],
];
const projects = browsers.flatMap(([name, device]) => [
  { name: `${name}-375`, use: { ...device, viewport: { width: 375, height: 667 } } },
  { name: `${name}-1280`, use: { ...device, viewport: { width: 1280, height: 800 } }, grep: /@width/ },
]);

export default defineConfig({
  testDir: 'tests/browser',
  timeout: 30000,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://127.0.0.1:4173/' },
  projects,
  webServer: {
    command: 'npm run build && node scripts/serve.mjs dist 4173',
    url: 'http://127.0.0.1:4173/',
    timeout: 30000,
    reuseExistingServer: !process.env.CI,
  },
});

import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.UNDERLOT_TEST_PORT ?? 4391);

export default defineConfig({
  testMatch: /.*\.spec\.ts/,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: true,
  // One worker: the software WebGL of the 3D page saturates the CPU and starves parallel browsers.
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: 'phone', testDir: './tests', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' } },
    { name: 'e2e-phone', testDir: './e2e', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 } } },
    { name: 'e2e-desktop', testDir: './e2e', use: { viewport: { width: 1440, height: 900 } } },
  ],
});

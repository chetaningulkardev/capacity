import { defineConfig, devices } from '@playwright/test';

/**
 * The suite runs against the **packaged jar**, not `ng serve`.
 *
 * Every other test in this repository stubs one side of the wire: the Karma specs flush
 * fake HTTP responses and the Spring tests never load the bundle. That leaves a gap
 * exactly where the two meet — a route the server does not forward to `index.html`, a
 * bundle that was never copied into `static/`, a security rule that blocks an asset. Those
 * are invisible until someone opens the deployed application, which is the worst moment to
 * find them. Booting the real artefact is the only way to close that gap.
 *
 * A dedicated port and an in-memory database keep the run from touching a local instance
 * or a developer's data. In-memory also means every run starts from the same seeded state,
 * so the tests can assert on the demo teams.
 */
const PORT = Number(process.env.E2E_PORT ?? 8099);
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './tests',
  // A failing smoke test means the application does not start or does not render. Retrying
  // would only delay that verdict, so retries exist solely to absorb CI flake.
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  // Generous, because these are wall-clock limits on a machine whose speed is not a
  // property of the code under test. A loaded machine has taken this suite from two
  // minutes to twenty-six, and at that ratio a 30-second test budget fails during sign-in
  // — reporting an accessibility violation that is really a timeout, which is a worse
  // outcome than a slow run.
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `java -jar ../build/libs/capacity-management-0.0.1-SNAPSHOT.jar --spring.profiles.active=dev --server.port=${PORT}`,
    url: `${baseURL}/actuator/health`,
    // Never reuse: a server left over from another run may hold different data, and a
    // green suite against the wrong build is worse than a red one.
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe',
    env: {
      // Isolated from ./data so a run cannot corrupt or inherit local state.
      DB_URL: 'jdbc:h2:mem:e2e;DB_CLOSE_DELAY=-1',
      APP_DEMO_DATA_ENABLED: 'true'
    }
  }
});

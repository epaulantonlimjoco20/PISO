import { defineConfig, devices } from "@playwright/test";
import "dotenv/config";
const production=process.env.PISO_E2E_PRODUCTION === "1";
export default defineConfig({
  testDir:"./tests/e2e",
  outputDir:"./test-results/e2e",
  fullyParallel:true,
  // Live projects share one explicitly disposable account and its one-open-cycle constraint.
  workers:process.env.PISO_RUN_LIVE_E2E === "1" ? 1 : undefined,
  forbidOnly:!!process.env.CI,
  retries:process.env.CI?1:0,
  reporter:"list",
  use:{baseURL:process.env.PISO_E2E_BASE_URL||"http://127.0.0.1:3000",trace:process.env.PISO_RUN_LIVE_E2E==="1"?"off":"retain-on-failure",screenshot:"off",video:"off",channel:process.env.PISO_BROWSER_CHANNEL},
  webServer:process.env.PISO_E2E_EXTERNAL_SERVER === "1" ? undefined : {command:`${process.platform==="win32"?"npm.cmd":"npm"} run ${production?"start":"dev"} -- --hostname 127.0.0.1`,url:"http://127.0.0.1:3000",env:{NEXT_PUBLIC_APP_URL:"http://127.0.0.1:3000"},reuseExistingServer:!production&&!process.env.CI,timeout:120000},
  projects:[{name:"desktop",use:{...devices["Desktop Chrome"]}},{name:"mobile",use:{...devices["Pixel 5"]}},{name:"tablet",use:{viewport:{width:768,height:1024}}}],
});

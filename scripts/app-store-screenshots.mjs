// Captures App Store screenshots of the offline iOS bundle at the sizes App
// Store Connect requires. Run `pnpm mobile:build` first, then:
//   pnpm ios:screenshots
// Output: dist/app-store-screenshots/{iphone-6.9,ipad-13}/NN-name.png
import { createReadStream, existsSync, statSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const webRoot = resolve(root, "mobile", "out");
const outRoot = resolve(root, "dist", "app-store-screenshots");
if (!existsSync(join(webRoot, "index.html"))) {
  throw new Error("Run `pnpm mobile:build` before capturing screenshots.");
}

const types = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".txt": "text/plain",
  ".json": "application/json",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
};
const server = createServer((req, res) => {
  let file = join(webRoot, decodeURIComponent(req.url.split("?")[0]));
  if (existsSync(file) && statSync(file).isDirectory())
    file = join(file, "index.html");
  if (!file.startsWith(webRoot) || !existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    "content-type": types[extname(file)] ?? "application/octet-stream",
  });
  createReadStream(file).pipe(res);
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const base = `http://127.0.0.1:${server.address().port}/`;

const devices = [
  // 440×956 pt @3x = 1320×2868 px (iPhone 6.9" display)
  { name: "iphone-6.9", width: 440, height: 956, scale: 3, mobile: true },
  // 1032×1376 pt @2x = 2064×2752 px (iPad 13" display)
  { name: "ipad-13", width: 1032, height: 1376, scale: 2, mobile: true },
];

const tab = (page, name) =>
  page.getByRole("button", { name, exact: true }).last().click();

const browser = await chromium.launch();
for (const device of devices) {
  const dir = join(outRoot, device.name);
  await mkdir(dir, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: device.width, height: device.height },
    deviceScaleFactor: device.scale,
    isMobile: device.mobile,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const shot = async (n, label) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(dir, `${n}-${label}.png`) });
    console.log(`${device.name}/${n}-${label}.png`);
  };

  await page.goto(base);
  await page.waitForLoadState("networkidle");
  await shot("01", "learn");

  await page
    .getByRole("button", { name: "Continue learning", exact: true })
    .click();
  await page.waitForTimeout(400);
  await page.locator("main button[aria-pressed]").first().click();
  await shot("02", "lesson");

  await page.getByRole("button", { name: /Back to course/ }).click();
  await tab(page, "Words");
  await shot("03", "words");

  await tab(page, "Practice");
  await shot("04", "practice");

  await tab(page, "Progress");
  await shot("05", "progress");
  await context.close();
}
await browser.close();
server.close();
console.log(`Screenshots saved to ${outRoot}`);

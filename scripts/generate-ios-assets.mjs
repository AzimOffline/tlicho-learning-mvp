// Renders the iOS app icon and launch images from the SVG sources in
// resources/ into the Xcode asset catalog. Run after editing the artwork:
//   pnpm ios:assets
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const assets = resolve(root, "ios", "App", "App", "Assets.xcassets");

const iconSvg = await readFile(
  resolve(root, "resources", "app-icon.svg"),
  "utf8"
);
const iconUri = `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString("base64")}`;
const splashSvg = (
  await readFile(resolve(root, "resources", "splash.svg"), "utf8")
).replace("ICON_DATA_URI", iconUri);

const render = async (browser, svg, size, path) => {
  const page = await browser.newPage({
    viewport: { width: size, height: size },
    deviceScaleFactor: 1,
  });
  await page.setContent(
    `<html><body style="margin:0;background:#062a4d">${svg.replace(
      "<svg ",
      `<svg width="${size}" height="${size}" `
    )}</body></html>`
  );
  // JPEG would drop alpha but App Store icons must be PNG; Chromium writes
  // an opaque PNG because the page background is a solid colour.
  const png = await page.screenshot({ type: "png", omitBackground: false });
  await writeFile(path, png);
  await page.close();
  console.log(`wrote ${path}`);
};

const browser = await chromium.launch();
await render(
  browser,
  iconSvg,
  1024,
  resolve(assets, "AppIcon.appiconset", "AppIcon-512@2x.png")
);
for (const name of [
  "splash-2732x2732.png",
  "splash-2732x2732-1.png",
  "splash-2732x2732-2.png",
]) {
  await render(
    browser,
    splashSvg,
    2732,
    resolve(assets, "Splash.imageset", name)
  );
}
await browser.close();

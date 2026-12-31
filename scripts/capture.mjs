import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer-core");

const outDir = process.argv[2] || "/tmp/zo-shots/after";
const prefix = process.argv[3] || "after";
const url = process.env.ZO_URL || "http://127.0.0.1:5173/";
fs.mkdirSync(outDir, { recursive: true });

const scenes = [
  { name: "sanctuary", setup: `g.debugSanctuary()` },
  { name: "combat-kiln", setup: `g.debugEnter(1, false)` },
  { name: "puzzle-kiln", setup: `g.debugPuzzle()` },
  { name: "boss-kiln", setup: `g.debugEnter(1, true)` },
  { name: "combat-ossuary", setup: `g.debugEnter(2, false)` },
  { name: "puzzle-ossuary", setup: `g.mode='coop'; g.floor=2; g.room=2; g.startRoom();` },
  { name: "boss-ossuary", setup: `g.debugEnter(2, true)` },
  { name: "combat-vault", setup: `g.debugEnter(3, false)` },
  { name: "boss-vault", setup: `g.debugEnter(3, true)` },
  { name: "combat-spire", setup: `g.debugNewEnemies()` },
  { name: "boss-spire", setup: `g.debugFloor4()` },
];

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome-stable",
  headless: "new",
  args: [
    "--no-sandbox",
    "--disable-gpu-sandbox",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--enable-webgl",
    "--window-size=1280,720",
  ],
  defaultViewport: { width: 1280, height: 720, deviceScaleFactor: 1 },
});

const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});

await page.goto(url, { waitUntil: "networkidle0", timeout: 60000 });
await page.waitForFunction(() => window.__ZO_GAME__, { timeout: 20000 });
await page.evaluate(() => {
  window.__ZO_GAME__.setGraphics("high");
});
await new Promise((r) => setTimeout(r, 800));

const report = [];
for (const scene of scenes) {
  await page.evaluate((setup) => {
    const g = window.__ZO_GAME__;
    eval(setup);
  }, scene.setup);
  await new Promise((r) => setTimeout(r, 2800));
  const info = await page.evaluate(() => window.__ZO_GAME__.getDebug());
  const file = path.join(outDir, `${prefix}-${scene.name}.png`);
  await page.screenshot({ path: file, type: "png" });
  report.push({ scene: scene.name, file, ...info });
  console.log(JSON.stringify({ scene: scene.name, calls: info.perf?.calls, tris: info.perf?.triangles, tier: info.quality, enemies: info.enemies, floor: info.floor, room: info.room, sceneName: info.scene }));
}

fs.writeFileSync(path.join(outDir, `${prefix}-report.json`), JSON.stringify({ errors, report }, null, 2));
console.log("errors", errors);
await browser.close();
if (errors.length) process.exitCode = 2;

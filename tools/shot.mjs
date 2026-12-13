/* Captures d'écran RÉELLES via Chrome DevTools Protocol (zéro dépendance).
   Usage : node tools/shot.mjs <dossier-sortie> <url> <fichier> [<url> <fichier> ...]
   Géométrie (env) : SHOT_W / SHOT_H / SHOT_DSF / SHOT_MOBILE — défaut 390×844 @2x.
   Nécessite Google Chrome installé (chemin CHROME ci-dessous). */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9333;
const OUT = process.argv[2];
const JOBS = [];
for (let i = 3; i < process.argv.length; i += 2) JOBS.push({ url: process.argv[i], file: process.argv[i + 1] });
if (!OUT || !JOBS.length) {
  console.error("Usage : node tools/shot.mjs <dossier-sortie> <url> <fichier> [...]");
  process.exit(1);
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cdp-prof-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`,
  "--hide-scrollbars", "about:blank",
], { stdio: "ignore" });

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function debugUrl() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      const j = await r.json();
      if (j.webSocketDebuggerUrl) return j.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error("debugger Chrome indisponible");
}

const browserWs = new WebSocket(await debugUrl());
await new Promise((res, rej) => { browserWs.onopen = res; browserWs.onerror = rej; });

let seq = 0;
const waiting = new Map();
browserWs.onmessage = ev => {
  const m = JSON.parse(ev.data);
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
};
const send = (method, params = {}, sessionId) => new Promise(res => {
  const id = ++seq;
  waiting.set(id, res);
  browserWs.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});

// onglet "page" dédié
const t = await send("Target.createTarget", { url: "about:blank" });
const sessionId = (await send("Target.attachToTarget", { targetId: t.result.targetId, flatten: true })).result.sessionId;

await send("Page.enable", {}, sessionId);
const W = Number(process.env.SHOT_W || 390);      // largeur CSS
const H = Number(process.env.SHOT_H || 844);      // hauteur CSS
const DSF = Number(process.env.SHOT_DSF || 2);    // densité de pixels
const MOB = process.env.SHOT_MOBILE !== "0";      // "0" = desktop
await send("Emulation.setDeviceMetricsOverride", {
  width: W, height: H, deviceScaleFactor: DSF, mobile: MOB,
  screenWidth: W, screenHeight: H,
}, sessionId);

for (const job of JOBS) {
  await send("Page.navigate", { url: "about:blank" }, sessionId);   // évite la nav par hash seul
  await sleep(500);
  await send("Page.navigate", { url: job.url }, sessionId);
  await sleep(6000);                       // laisser le temps aux graphiques + seed
  const diag = await send("Runtime.evaluate", {
    expression: `JSON.stringify({vw:innerWidth,vh:innerHeight,mq640:matchMedia('(max-width:640px)').matches,brand:getComputedStyle(document.querySelector('.brand')).display,bl:getComputedStyle(document.querySelector('.bl')).display,tab:getComputedStyle(document.querySelector('.tabbar')).display})`,
    returnByValue: true,
  }, sessionId);
  console.log("  diag " + job.file + " : " + (diag.result && diag.result.result ? diag.result.result.value : "?"));
  /* ré-applique la géométrie juste avant capture (sinon la surface peut dater du lancement) */
  await send("Emulation.setDeviceMetricsOverride", {
    width: W, height: H, deviceScaleFactor: DSF, mobile: MOB,
    screenWidth: W, screenHeight: H,
  }, sessionId);
  await sleep(400);
  const shot = await send("Page.captureScreenshot", { format: "png" }, sessionId);
  if (!shot.result || !shot.result.data) { console.log("KO  " + job.file); continue; }
  const file = path.join(OUT, job.file);
  fs.writeFileSync(file, Buffer.from(shot.result.data, "base64"));
  console.log(`OK  ${job.file} (${Math.round(fs.statSync(file).size / 1024)} Ko)`);
}

await send("Target.closeTarget", { targetId: t.result.targetId });
browserWs.close();
chrome.kill();
try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
process.exit(0);

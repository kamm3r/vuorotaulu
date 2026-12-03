// Selaintarkistukset: käy demon läpi headless-Chromiumissa Chrome DevTools Protocolin kautta.
// Käyttö: npm run e2e   (rakentaa dist/:n, käynnistää vite preview'n ja ajaa tarkistukset)
// Chromiumin polun voi antaa ympäristömuuttujalla CHROME. Kuvakaappaukset: SHOTS=kansio.
// Julkaistun version tarkistus: URL=https://kamm3r.github.io/vuorotaulu/ node e2e/check.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 4179;
const shotsDir = process.env.SHOTS;
const profile = mkdtempSync(join(tmpdir(), "vuorotaulu-e2e-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = spawn(
  process.env.CHROME ?? "chromium",
  ["--headless", "--disable-gpu", "--no-sandbox", "--remote-debugging-port=9333", "--window-size=1440,900", `--user-data-dir=${profile}`, "about:blank"],
  { stdio: "ignore" },
);
const cleanup = () => {
  chrome.kill();
  server.kill();
  rmSync(profile, { recursive: true, force: true });
};

let targets;
for (let i = 0; i < 50; i++) {
  try {
    targets = await (await fetch("http://127.0.0.1:9333/json")).json();
    break;
  } catch {
    await wait(200);
  }
}
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(`${process.env.URL ?? `http://127.0.0.1:${PORT}/`}`)).ok) break;
  } catch {
    await wait(200);
  }
}
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  pending.get(m.id)?.(m);
});
const send = (method, params = {}) =>
  new Promise((r) => {
    const i = ++id;
    pending.set(i, r);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true })).result.result.value;
const shot = async (name) => {
  if (!shotsDir) return;
  mkdirSync(shotsDir, { recursive: true });
  const r = await send("Page.captureScreenshot");
  writeFileSync(join(shotsDir, `${name}.png`), Buffer.from(r.result.data, "base64"));
};
const click = (label) =>
  ev(`(() => { const b=[...document.querySelectorAll("button")].find(b=>b.getAttribute("aria-label")?.startsWith(${JSON.stringify(label)})||b.textContent.trim().startsWith(${JSON.stringify(label)})); b.click(); return !!b; })()`);
let passed = 0;
let failed = 0;
const check = (name, cond) => {
  console.log(`${cond ? "PASS" : "FAIL"} ${name}`);
  cond ? passed++ : failed++;
};
const viewport = (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 800 });

await send("Page.enable");
await send("Page.navigate", { url: `${process.env.URL ?? `http://127.0.0.1:${PORT}/`}` });
await wait(1200);

const segs = () => ev(`[...document.querySelectorAll(".lane .blk")].map(b=>b.title).sort().join("|")`);
const openCount = () => ev(`document.querySelectorAll(".ticket.is-open").length`);
const lane = (name) => `[...document.querySelectorAll(".lane")].find(r=>r.querySelector(".who-name")?.textContent.startsWith(${JSON.stringify(name)}))`;
const group = (k) => ev(`[...document.querySelectorAll(".lane.is-${k} .who-name")].map(e=>e.textContent).join(",")`);
const overflow = () => ev(`document.documentElement.scrollWidth - window.innerWidth`);
const at = async (name, hour) =>
  ev(`(()=>{const t=${lane(name)}.querySelector(".track").getBoundingClientRect();const h0=+document.querySelector(".hour").textContent;const h1=+[...document.querySelectorAll(".hour")].at(-1).textContent;return {x:t.left+(${hour}-h0)/(h1-h0)*t.width,y:t.top+t.height/2}})()`);
const hover = async (p) => {
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y });
  await wait(150);
};
const clickAt = async (p) => {
  await hover(p);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: p.x, y: p.y, button: "left", clickCount: 1 });
  await wait(400);
};
const ghost = () => ev(`(()=>{const g=document.querySelector(".ghost");return g?(g.classList.contains("is-clash")?"clash ":"free ")+g.firstChild.textContent:""})()`);
const why = (name) => ev(`${lane(name)}.querySelector(".who-why").textContent`);

try {
  // ---------- Työpöytä ----------
  const initial = await segs();
  check("headline counts open shifts", (await ev(`document.querySelector("h1").textContent`)) === "2 vuoroa ilman tekijää");
  check("open shifts show no time", (await ev(`[...document.querySelectorAll(".ticket.is-open")].map(t=>t.textContent).join("|")`)) === "Päiväkoti Tähtönen2,5 h|Rantakadun lääkärikeskus4 h");
  check("each cleaner shows nearest free time", (await why("Jari")) === "Ehtii klo 17.00–21.00" && (await why("Mikko")) === "Ehtii klo 19.00–23.00" && (await why("Sanna")) === "Ehtii klo 14.30–18.30");
  check("absent without button", (await group("absent")) === "Aino Laine" && (await ev(`${lane("Aino")}.querySelectorAll("button").length`)) === 0);
  await hover(await at("Mikko", 17));
  check("hover on busy time shows clash", (await ghost()) === "clash 15.00–19.00");
  await hover(await at("Mikko", 21));
  check("hover on free time shows free", (await ghost()) === "free 19.00–23.00");
  await shot("hover");

  await clickAt(await at("Mikko", 17));
  const alertText = await ev(`document.querySelector(".refusal")?.textContent ?? ""`);
  check("conflict names the blocking shift", alertText.includes("Myllypuron kirjasto") && alertText.includes("16.00–19.00") && alertText.includes("ennallaan"));
  check("schedule unchanged after conflict", (await segs()) === initial && (await openCount()) === 2);
  check("blocking block highlighted", (await ev(`[...document.querySelectorAll(".blk.is-hit")].map(b=>b.title).join("|")`)).includes("Myllypuron"));
  check("row still offers its free time after refusal", (await why("Mikko")) === "Ehtii klo 19.00–23.00");
  check("no separate assign buttons", (await ev(`document.querySelectorAll(".btn-primary").length`)) === 0);
  check("rejection not listed as a change", (await ev(`document.querySelectorAll(".log").length`)) === 0);
  await shot("conflict");

  await click("Määrää Jari");
  await wait(700);
  check("success toast", (await ev(`document.querySelector(".toast")?.textContent ?? ""`)).includes("Jari Koskinen"));
  check("shift now in Jari's lane", await ev(`${lane("Jari")}.textContent.includes("Rantakadun")`));
  check("no block text cut off", await ev(`[...document.querySelectorAll(".blk")].every(b=>b.scrollHeight<=b.clientHeight+1)`));
  check("ticket filled shows chosen time", (await ev(`document.querySelector(".ticket.is-filled")?.textContent ?? ""`)).includes("17.00–21.00"));
  check("moves on to the other open shift", (await ev(`document.querySelector(".ticket.is-selected .ticket-site").textContent`)) === "Päiväkoti Tähtönen" && (await openCount()) === 1);
  await shot("success");
  await click("Peru");
  await wait(300);
  check("undo reopens shift", (await openCount()) === 2 && (await segs()) === initial);
  await clickAt(await at("Leena", 20));
  check("click on free spot assigns there", await ev(`${lane("Leena")}.textContent.includes("18.00–22.00")`));
  check("change list shows one entry", (await ev(`document.querySelector(".log summary")?.textContent`)) === "Muutokset tänään (1)");
  await click("Määrää Sanna");
  await wait(300);
  check("all done", (await openCount()) === 0 && (await ev(`document.querySelector("h1").textContent`)) === "Kaikilla vuoroilla on tekijä");
  await shot("done");
  await click("Palauta alkutilanne");
  await wait(300);
  check("reset restores schedule", (await segs()) === initial && (await openCount()) === 2);
  check("reset clears changes", (await ev(`document.querySelectorAll(".log").length`)) === 0);

  // ---------- Puhelin ----------
  for (const w of [390, 320]) {
    await viewport(w, 1700);
    await wait(400);
    check(`no horizontal overflow at ${w}px`, (await overflow()) <= 0);
  }
  await viewport(390, 1700);
  await wait(300);
  check("tap targets >= 44px", await ev(`[...document.querySelectorAll(".why-btn,.ticket.is-open")].every(b=>b.getBoundingClientRect().height>=44)`));
  await shot("mobile");
  check("mobile blocks show short times", (await ev(`${lane("Mikko")}.querySelector(".blk .narrow-only").textContent`)) === "6–10");
  check("mobile axis names the shift", (await ev(`document.querySelector(".axis-target")?.textContent`)) === "Rantakadun lääkärikeskus · 4 h");
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  const touch = async (type, p) => {
    await send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: p.x, y: p.y }] });
    await wait(80);
  };
  const tap = async (p) => {
    await touch("touchStart", p);
    await touch("touchEnd", p);
    await wait(250);
  };
  await tap(await at("Mikko", 17));
  check("tap on busy time is refused, schedule kept", (await ev(`document.querySelector(".refusal")?.textContent ?? ""`)).includes("16.00–19.00") && (await segs()) === initial);
  await shot("mobile-conflict");
  await touch("touchStart", await at("Mikko", 12));
  await touch("touchMove", await at("Mikko", 14));
  await touch("touchMove", await at("Mikko", 13));
  check("dragging shows the time before release", (await ghost()).startsWith("free") && (await openCount()) === 2);
  await touch("touchEnd", await at("Mikko", 13));
  await wait(400);
  check("release assigns at that time", (await ev(`${lane("Mikko")}.textContent`)).includes("11–15") && (await openCount()) === 1);
  await click("Peru");
  await wait(300);
  check("undo after tap", (await openCount()) === 2 && (await segs()) === initial);
  await click("Määrää Sanna");
  await wait(400);
  check("suggested-time chip assigns", (await ev(`${lane("Sanna")}.textContent`)).includes("14.30–18.30") && (await openCount()) === 1);
  await viewport(390, 760);
  await ev(`window.scrollTo(0, 500)`);
  await wait(300);
  check("axis stays visible while scrolling", await ev(`Math.abs(document.querySelector(".lane-axis").getBoundingClientRect().top) < 2`));
} finally {
  ws.close();
  cleanup();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;

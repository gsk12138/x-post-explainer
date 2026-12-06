import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import puppeteer from "puppeteer-core";

const PORT = 4173;
const BASE = `http://127.0.0.1:${PORT}/`;
const shot = (name) => `screenshots/${name}.png`;

const server = spawn("python3", ["-m", "http.server", String(PORT), "--directory", "site"], {
  stdio: "ignore",
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(BASE);
      if (res.ok) return;
    } catch {
      /* retry */
    }
    await sleep(150);
  }
  throw new Error("site did not start");
}

const problems = [];
function check(cond, message) {
  if (!cond) problems.push(message);
  else console.log("ok", message);
}

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"],
});

try {
  await waitForServer();
  await mkdir("screenshots", { recursive: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector("[data-sample='lab']");

  const title = await page.title();
  check(title.includes("帖解"), `title: ${title}`);
  const h1 = await page.$eval("h1", (el) => el.textContent);
  check(h1.includes("英文帖子"), "hero heading");
  const trust = await page.$eval(".trust", (el) => el.textContent);
  check(trust.includes("localStorage") || trust.includes("这台浏览器"), "key storage note is visible");

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 1, `desktop overflow ${overflow}px`);
  await page.screenshot({ path: shot("desktop"), fullPage: false });

  await page.click("[data-sample='lab']");
  await page.waitForFunction(
    () => (document.querySelector("#caption")?.textContent || "").includes("未调用模型"),
    { timeout: 15000 },
  );
  const summary = await page.$eval(".pull", (el) => el.textContent);
  check(summary.includes("小模型"), `demo summary: ${summary}`);
  const note = await page.$eval(".note-term", (el) => el.textContent);
  check(note.toLowerCase().includes("ngl"), `first note: ${note}`);
  check((await page.$("#rerun")) !== null, "demo rerun button");
  await page.evaluate(() => document.querySelector("#result").scrollIntoView({ block: "start" }));
  await sleep(200);
  await page.screenshot({ path: shot("result"), fullPage: false });
  await page.evaluate(() => {
    const reading = document.querySelector("#reading");
    const block = [...reading.querySelectorAll(".block")].find((el) => el.textContent.includes("拆开讲"));
    block?.scrollIntoView({ block: "start" });
  });
  await sleep(150);
  await page.screenshot({ path: shot("notes"), fullPage: false });
  await page.browserContext().overridePermissions("http://127.0.0.1:4173", ["clipboard-read", "clipboard-write"]);
  await page.click("[data-act='copy-zh']");
  await page.waitForFunction(() => (document.querySelector("#toast")?.textContent || "").includes("已复制"));
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  check(copied.includes("说真的"), "copy translation");
  await page.evaluate(() => {
    const reading = document.querySelector("#reading");
    const block = [...reading.querySelectorAll(".block")].find((el) => el.textContent.includes("拆开讲"));
    block?.scrollIntoView({ block: "start" });
  });
  await sleep(100);
  await page.evaluate(() => {
    const toast = document.querySelector("#toast");
    if (toast) toast.dataset.show = "false";
  });
  await page.click("#theme");
  await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");
  await page.screenshot({ path: shot("dark"), fullPage: false });
  check((await page.evaluate(() => document.documentElement.dataset.theme)) === "dark", "dark theme");

  await page.click("#history-button");
  await page.waitForSelector(".h-title");
  const historyTitle = await page.$eval(".h-title", (el) => el.textContent);
  check(historyTitle.includes("小模型"), `history saved demo: ${historyTitle}`);
  await page.screenshot({ path: shot("history"), fullPage: false });
  await page.click("[data-open]");
  await page.waitForFunction(() => !document.querySelector("#history-dialog").open);
  check((await page.$eval(".pull", (el) => el.textContent)).includes("小模型"), "history restore");

  await page.click("#theme");
  await page.click("#clear-input");
  await page.$eval("#input", (el) => {
    el.value = "https://x.com/jack/status/20";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const detect = await page.$eval("#detect", (el) => el.textContent);
  check(detect.includes("帖子链接"), `detect: ${detect}`);
  await page.click("#go");
  await page.waitForFunction(
    () => (document.querySelector(".original-text")?.textContent || "").includes("twttr") || (document.querySelector(".error")?.textContent || "").length > 0,
    { timeout: 20000 },
  );
  const fetched = await page.$eval("body", (el) => el.innerText);
  check(fetched.includes("just setting up my twttr"), "oEmbed fetched jack's post in the browser");
  check(fetched.includes("正文已经在左边") || fetched.includes("还差"), "asks for a key instead of failing closed");
  await page.screenshot({ path: shot("fetched"), fullPage: false });

  let sawGrok = null;
  page.on("request", (request) => {
    if (!request.url().includes("api.x.ai") || request.method() === "OPTIONS") {
      request.continue();
      return;
    }
    const auth = request.headers().authorization || "";
    let body = {};
    try {
      body = JSON.parse(request.postData() || "{}");
    } catch {
      body = {};
    }
    sawGrok = { auth, body };
    if (auth.includes("xai-bad")) {
      request.respond({
        status: 401,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify({ error: "Incorrect API key provided." }),
      });
      return;
    }
    const content = [
      "§总结",
      "模拟的一句话总结。",
      "§翻译",
      "这是模拟译文，用来证明流式输出。",
      "§解读",
      "- **ship** — 交付出去。",
      "§要点",
      "- 这条是在催人把东西发出去。",
      "§词汇",
      "- ship — 交付；动词；Ship the draft.（把草稿交出去。）",
    ].join("\n");
    const payload = [
      'data: {"choices":[{"index":0,"delta":{"reasoning_content":"..."}}]}\n\n',
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: "stop" }] })}\n\n`,
      "data: [DONE]\n\n",
    ].join("");
    request.respond({
      status: 200,
      contentType: "text/event-stream",
      headers: {
        "access-control-allow-origin": "*",
        "access-control-expose-headers": "*",
        "access-control-allow-headers": "*",
      },
      body: payload,
    });
  });
  await page.setRequestInterception(true);

  await page.click("#open-key-inline");
  await page.waitForSelector("#key-input");
  await page.screenshot({ path: shot("key"), fullPage: false });
  await page.click("#key-input", { clickCount: 3 });
  await page.type("#key-input", "xai-browser-test");
  await page.click("#key-save");
  try {
    await page.waitForFunction(
      () => (document.querySelector(".translation")?.textContent || "").includes("模拟译文"),
      { timeout: 10000 },
    );
  } catch (error) {
    const debug = await page.evaluate(() => ({
      status: document.querySelector("#status")?.textContent,
      error: document.querySelector(".error")?.innerText,
      caption: document.querySelector("#caption")?.textContent,
      banner: document.querySelector("#banner")?.innerText,
      reading: document.querySelector("#reading")?.innerText?.slice(0, 400),
      key: localStorage.getItem("tiexie.apiKey.v1"),
    }));
    console.error("grok mock debug", JSON.stringify({ debug, sawGrok, errors }, null, 2));
    throw error;
  }
  check(sawGrok?.body?.model === "grok-4.7", `model sent: ${sawGrok?.body?.model}`);
  check(sawGrok?.body?.stream === true, "stream true");
  check(sawGrok?.body?.reasoning_effort === "low", `effort ${sawGrok?.body?.reasoning_effort}`);
  check(sawGrok?.auth === "Bearer xai-browser-test", "authorization header");
  check(JSON.stringify(sawGrok?.body).includes("just setting up my twttr"), "prompt contains the fetched post");
  check(!(JSON.stringify(sawGrok?.body).includes("xai-browser-test")), "prompt does not contain the key");
  const caption = await page.$eval("#caption", (el) => el.textContent);
  check(caption.includes("grok-4.7"), `caption: ${caption}`);
  await page.screenshot({ path: shot("grok-mock"), fullPage: false });

  const stored = await page.evaluate(() => ({
    key: localStorage.getItem("tiexie.apiKey.v1"),
    history: localStorage.getItem("tiexie.history.v1"),
  }));
  check(stored.key === "xai-browser-test", "key stored locally");
  check(!stored.history.includes("xai-browser-test"), "history does not contain the key");

  await page.evaluate(() => localStorage.setItem("tiexie.apiKey.v1", "xai-bad-key"));
  await page.click("#go");
  await page.waitForFunction(
    () => (document.querySelector(".error h3")?.textContent || "").includes("密钥"),
    { timeout: 10000 },
  );
  check(true, "bad key shows a Chinese error");

  const clean = await browser.createBrowserContext();
  const mobile = await clean.newPage();
  await mobile.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mobile.goto(`${BASE}?demo=timeline`, { waitUntil: "domcontentloaded" });
  await mobile.evaluate(() => document.fonts.ready);
  await mobile.waitForFunction(
    () => (document.querySelector("#caption")?.textContent || "").includes("未调用模型"),
    { timeout: 15000 },
  );
  const mobileOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(mobileOverflow <= 1, `mobile overflow ${mobileOverflow}px`);
  await mobile.screenshot({ path: shot("mobile"), fullPage: false });
  await mobile.evaluate(() => document.querySelector("#result")?.scrollIntoView({ block: "start" }));
  await sleep(200);
  await mobile.screenshot({ path: shot("mobile-result"), fullPage: false });
  await clean.close();

  const og = await browser.newPage();
  await og.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  await og.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;height:100%}
    body{display:flex;align-items:center;background:#efeae1;color:#221e1a;font-family:"WenQuanYi Micro Hei","Noto Sans SC",sans-serif;
      background-image:radial-gradient(rgba(70,48,24,.05) .8px,transparent .8px);background-size:8px 8px}
    .card{padding:72px 84px;max-width:980px}
    .seal{width:72px;height:72px;display:grid;place-items:center;border:2px solid #b6402c;border-radius:20px;color:#b6402c;font-size:34px;box-shadow:inset 0 0 0 5px rgba(182,64,44,.18)}
    h1{font-size:84px;margin:22px 0 0;letter-spacing:.04em;font-weight:650}
    .sub{margin-top:8px;font-size:28px;color:#5c554c}
    p{font-size:36px;line-height:1.45;margin:28px 0 0;max-width:16em}
    .url{margin-top:36px;color:#1d6b56;font-size:24px}
  </style></head><body><div class="card"><div class="seal">帖</div><h1>帖解</h1><div class="sub">X 英文帖子中文解读器</div><p>英文帖子，读成用得上的中文。</p><div class="url">gsk12138.github.io/x-post-explainer</div></div></body></html>`, { waitUntil: "domcontentloaded" });
  await og.screenshot({ path: "site/og.png" });

  const noisy = errors.filter((item) => !/favicon|fonts\.g|net::ERR|401 \(Unauthorized\)|status of 401/i.test(item));
  check(noisy.length === 0, `console errors: ${noisy.join(" | ") || "none"}`);
} finally {
  await browser.close();
  server.kill();
}

if (problems.length) {
  console.error("\nFAILED");
  for (const problem of problems) console.error(" -", problem);
  process.exit(1);
}
console.log("\nall browser checks passed");

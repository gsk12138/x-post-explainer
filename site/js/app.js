/**
 * 页面本身：输入、演示、抓帖、流式解读、历史和外观。
 * 密钥从不离开这台浏览器。
 */

import { readingHtml, parseSections, hasAnySection, toMarkdown, shareText, relativeTime, wordCount, escapeHtml } from "./format.js";
import { classifyInput, fetchStatus, fetchFailureMessage, linkify } from "./post.js";
import { buildMessages, streamExplanation, explainFailure, normalizeKey, MODELS, DEFAULT_MODEL } from "./grok.js";
import { getKey, setKey, getTheme, setTheme, getPrefs, setPrefs, getHistory, remember, removeHistory, clearHistory } from "./store.js";
import { SAMPLES, sampleById } from "./samples.js";

const MAX_CHARS = 12000;
const PALETTE = ["#b6402c", "#1d6b56", "#8a5a2a", "#3f5278"];

const els = {
  themeButton: document.querySelector("#theme"),
  historyButton: document.querySelector("#history-button"),
  historyCount: document.querySelector("#history-count"),
  keyButton: document.querySelector("#key-button"),
  form: document.querySelector("#composer"),
  input: document.querySelector("#input"),
  go: document.querySelector("#go"),
  clearInput: document.querySelector("#clear-input"),
  detect: document.querySelector("#detect"),
  status: document.querySelector("#status"),
  chips: document.querySelector("#chips"),
  result: document.querySelector("#result"),
  original: document.querySelector("#original"),
  banner: document.querySelector("#banner"),
  reading: document.querySelector("#reading"),
  error: document.querySelector("#error"),
  actions: document.querySelector("#actions"),
  caption: document.querySelector("#caption"),
  readingWrap: document.querySelector("#reading-wrap"),
  keyDialog: document.querySelector("#key-dialog"),
  keyInput: document.querySelector("#key-input"),
  keySave: document.querySelector("#key-save"),
  keyClear: document.querySelector("#key-clear"),
  keyClose: document.querySelector("#key-close"),
  historyClose: document.querySelector("#history-close"),
  model: document.querySelector("#model"),
  modelCustom: document.querySelector("#model-custom"),
  effort: document.querySelector("#effort"),
  vocab: document.querySelector("#vocab"),
  historyDialog: document.querySelector("#history-dialog"),
  historyList: document.querySelector("#history-list"),
  historyClear: document.querySelector("#history-clear"),
  toast: document.querySelector("#toast"),
  how: document.querySelector("#how"),
  themeColor: document.querySelector("#theme-color"),
};

const view = blankView();
const session = { abort: null, timers: [] };
let runId = 0;
let pendingRun = false;
let toastTimer = 0;
let armHistory = 0;

function blankView() {
  return {
    post: null,
    sections: {},
    raw: "",
    streaming: false,
    mode: null,
    model: "",
    effort: "",
    sampleId: null,
    error: null,
    needKey: false,
    truncated: false,
    finish: null,
    stopped: false,
    fetching: false,
    busy: false,
  };
}

function resetView() {
  const next = blankView();
  for (const key of Object.keys(view)) delete view[key];
  Object.assign(view, next);
}

function hue(seed) {
  let hash = 0;
  for (const ch of String(seed || "帖")) hash = (hash * 33 + ch.codePointAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

function initialOf(post) {
  const seed = post.handle || post.authorName || "帖";
  return Array.from(seed)[0] || "帖";
}

function setStatus(text) {
  els.status.textContent = text || "";
}

function toast(message) {
  els.toast.textContent = message;
  els.toast.dataset.show = "true";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.dataset.show = "false";
  }, 2400);
}

function setBusy(busy) {
  view.busy = busy;
  els.go.textContent = busy ? "停止" : "解读这篇";
  els.go.classList.toggle("is-stop", busy);
  els.go.setAttribute("aria-label", busy ? "停止解读" : "解读这篇");
}

function stopQuiet() {
  session.abort?.abort();
  session.abort = null;
  for (const timer of session.timers) clearTimeout(timer);
  session.timers = [];
}

function stop() {
  if (!view.busy && !view.streaming && !view.fetching) return;
  stopQuiet();
  view.streaming = false;
  view.fetching = false;
  view.stopped = Boolean(view.raw);
  view.sections = parseSections(view.raw);
  setBusy(false);
  setStatus("已停止");
  render();
}

function applyTheme(theme, { persist = true } = {}) {
  document.documentElement.dataset.theme = theme;
  if (persist) setTheme(theme);
  const toDark = theme !== "dark";
  els.themeButton.setAttribute("aria-label", toDark ? "切换到深色" : "切换到浅色");
  if (els.themeColor) els.themeColor.setAttribute("content", theme === "dark" ? "#12110f" : "#efeae1");
}

function reflectKey() {
  const on = Boolean(getKey());
  els.keyButton.dataset.on = on ? "true" : "false";
  els.keyButton.querySelector(".key-label").textContent = on ? "已保存" : "密钥";
}

function updateDetect() {
  const classified = classifyInput(els.input.value);
  const label = {
    empty: "",
    url: "识别为帖子链接 · 会先向 X 要正文",
    profile: "这像是主页链接 · 需要带 /status/ 的地址",
    text: "识别为英文原文",
  }[classified.kind];
  els.detect.textContent = label;
  els.detect.dataset.kind = classified.kind;
}

function renderChips() {
  els.chips.innerHTML = SAMPLES.map(
    (sample) => `<button type="button" class="chip" data-sample="${sample.id}">
      <span class="chip-kicker">${escapeHtml(sample.kicker)}</span>
      <span class="chip-title">${escapeHtml(sample.chip)}</span>
      <span class="chip-blurb">${escapeHtml(sample.blurb)}</span>
    </button>`,
  ).join("");
}

function updateHistoryCount() {
  const count = getHistory().length;
  els.historyCount.textContent = count ? String(count) : "";
  els.historyCount.hidden = !count;
}

function renderHistoryList() {
  const items = getHistory();
  updateHistoryCount();
  if (!items.length) {
    els.historyList.innerHTML = `<p class="empty-history">还没有记录。解读完一条，会留在这台浏览器里，关掉页面也还在。</p>`;
    return;
  }
  els.historyList.innerHTML = items
    .map((item) => {
      const title = item.sections?.总结 || (item.post?.text || "").slice(0, 48);
      const meta = `${relativeTime(item.createdAt)} · ${item.mode === "demo" ? "演示" : item.model || "Grok"}`;
      return `<article class="h-item">
        <button type="button" class="h-open" data-open="${escapeHtml(item.id)}">
          <span class="h-title">${escapeHtml(title)}</span>
          <span class="h-meta">${escapeHtml(meta)}</span>
        </button>
        <button type="button" class="h-del" data-del="${escapeHtml(item.id)}" aria-label="删除这条记录">删除</button>
      </article>`;
    })
    .join("");
}

function sourceBadge(post) {
  if (post.source === "oembed") return "从 X 抓取";
  if (post.source === "paste") return "你贴的正文";
  if (post.fictional) return "演示文稿";
  return "公开帖原文";
}

function originalHtml() {
  const post = view.post;
  if (!post) return "";
  if (view.fetching) {
    return `<div class="skel" role="status"><p>正在向 X 要正文…</p>${post.url ? `<p class="skel-url">${escapeHtml(post.url)}</p>` : ""}</div>`;
  }
  if (!post.text) {
    const link = post.url
      ? `<a href="${escapeHtml(post.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(post.url)}</a>`
      : "";
    return `<p class="miss">正文没有回来。</p><p class="skel-url">${link}</p>`;
  }
  const color = hue(`${post.handle}${post.authorName}`);
  const handle = post.handle
    ? `<a class="handle" href="${escapeHtml(post.authorUrl || `https://x.com/${post.handle}`)}" target="_blank" rel="noopener noreferrer">@${escapeHtml(post.handle)}</a>`
    : "";
  const open = post.url
    ? `<a class="text-link" href="${escapeHtml(post.url)}" target="_blank" rel="noopener noreferrer">在 X 上打开</a>`
    : "";
  return `<header class="who">
      <span class="avatar" style="--avatar:${color}" aria-hidden="true">${escapeHtml(initialOf(post))}</span>
      <span class="who-text">
        <strong>${escapeHtml(post.authorName || "原文")}</strong>
        ${handle}
      </span>
    </header>
    ${post.date ? `<p class="when">${escapeHtml(post.date)}</p>` : ""}
    <blockquote class="original-text" lang="en">${linkify(post.text)}</blockquote>
    ${post.fictional ? `<p class="aside">这段英文是为演示写的，不是某人的真实帖子。</p>` : ""}
    ${post.hasMedia ? `<p class="aside">公开接口只给到图片或卡片的短链，下面的解读依据是文字。</p>` : ""}
    ${view.truncated ? `<p class="aside">原文很长，送给 Grok 的是前 ${MAX_CHARS} 个字符。</p>` : ""}
    <footer class="original-foot">
      <span class="badge">${escapeHtml(sourceBadge(post))}</span>
      <span>${wordCount(post.text)} 个词</span>
      ${open}
    </footer>`;
}

function bannerHtml() {
  if (view.mode === "demo" && !view.streaming) {
    const line = view.post?.fictional
      ? "英文和中文都是预先准备的，没有<span class=\"nowrap\">调用 Grok</span>，也不消耗额度。"
      : "中文是预先写好的，没有<span class=\"nowrap\">调用 Grok</span>。左边是一条真实公开帖。";
    return `<div class="banner"><p><strong>演示模式。</strong>${line}</p><button type="button" id="rerun">用我的密钥重新解读</button></div>`;
  }
  if (view.needKey) {
    return `<div class="banner banner-key"><p><strong>正文已经在左边。</strong>要写成中文，需要你自己的 xAI 密钥。它只写进这台浏览器的 localStorage，本站没有服务器，也不会替你保管。</p><button type="button" id="open-key-inline">放入密钥</button></div>`;
  }
  return "";
}

function actionsHtml() {
  if (view.streaming || view.fetching) return "";
  if (!hasAnySection(view.sections)) return "";
  return `<div class="action-row">
    <button type="button" data-act="copy-zh">复制译文</button>
    <button type="button" data-act="copy-all">复制全部</button>
    <button type="button" data-act="share">分享</button>
  </div>`;
}

function captionHtml() {
  if (view.streaming && view.mode === "demo") return "演示正在展开";
  if (view.streaming) return "Grok 正在写…";
  if (view.stopped && view.raw) return "已停止。已经出来的部分还留在上面。";
  if (view.mode === "demo" && hasAnySection(view.sections)) return "演示文稿 · 未调用模型";
  if (view.mode === "grok" && (hasAnySection(view.sections) || view.raw)) {
    const effort = view.effort === "high" ? "较高推理" : view.effort === "medium" ? "中等推理" : "较低推理";
    const cut = view.finish === "length" ? " 输出碰到了长度上限，可以再试一次。" : "";
    return `Grok · ${view.model || DEFAULT_MODEL} · ${effort} · 流式生成。${cut}`;
  }
  return "";
}

function errorHtml() {
  if (!view.error) return "";
  const detail = view.error.detail
    ? `<details class="error-raw"><summary>接口原文</summary><p>${escapeHtml(String(view.error.detail).slice(0, 500))}</p></details>`
    : "";
  return `<div class="error" role="alert"><h3>${escapeHtml(view.error.title || "出了点问题")}</h3><p>${escapeHtml(view.error.hint || "")}</p>${detail}</div>`;
}

function render() {
  const visible = Boolean(view.post || view.error);
  els.result.hidden = !visible;
  if (!visible) return;
  els.original.innerHTML = originalHtml();
  els.banner.innerHTML = bannerHtml();
  els.reading.innerHTML = view.fetching
    ? ""
    : readingHtml({ sections: view.sections, raw: view.raw, streaming: view.streaming });
  els.error.innerHTML = errorHtml();
  els.actions.innerHTML = actionsHtml();
  els.caption.textContent = captionHtml();
}

function reveal(force) {
  const wasHidden = els.result.hidden;
  render();
  if (wasHidden || force) {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    els.result.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }
}

async function copyText(text) {
  if (!text) {
    toast("还没有可以复制的内容");
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    toast("已复制");
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    toast(ok ? "已复制" : "没能复制，请长按文字");
  }
}

async function shareCurrent() {
  const text = shareText(view.post || {}, view.sections);
  if (navigator.share) {
    try {
      await navigator.share({ title: "帖解", text });
      return;
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
  }
  await copyText(text);
}

function saveCurrent() {
  if (!view.post?.text || !hasAnySection(view.sections)) return;
  remember({
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    mode: view.mode === "demo" ? "demo" : "grok",
    model: view.mode === "grok" ? view.model : "",
    sampleId: view.sampleId || "",
    post: view.post,
    sections: view.sections,
  });
  updateHistoryCount();
}

function playSample(sample) {
  const my = ++runId;
  stopQuiet();
  resetView();
  view.post = sample.post;
  view.mode = "demo";
  view.sampleId = sample.id;
  view.streaming = true;
  els.input.value = sample.fill;
  updateDetect();
  setBusy(true);
  setStatus("正在展开演示");
  reveal(true);

  const text = sample.output;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    finishDemo(my, text);
    return;
  }
  let index = 0;
  const tick = () => {
    if (my !== runId) return;
    index = Math.min(text.length, index + 18);
    view.raw = text.slice(0, index);
    view.sections = parseSections(view.raw);
    view.streaming = index < text.length;
    render();
    if (index < text.length) session.timers.push(setTimeout(tick, 24));
    else finishDemo(my, text);
  };
  tick();
}

function finishDemo(my, text) {
  if (my !== runId) return;
  view.raw = text;
  view.sections = parseSections(text);
  view.streaming = false;
  setBusy(false);
  saveCurrent();
  setStatus("这是演示，没有调用 Grok");
  render();
}

async function runUrl(status) {
  const my = ++runId;
  stopQuiet();
  resetView();
  view.fetching = true;
  view.post = {
    text: "",
    authorName: "",
    handle: status.user || "",
    authorUrl: status.user ? `https://x.com/${status.user}` : "",
    date: "",
    url: status.url,
    source: "oembed",
    fictional: false,
    hasMedia: false,
  };
  const controller = new AbortController();
  session.abort = controller;
  setBusy(true);
  setStatus("正在向 X 要正文…");
  reveal(true);
  try {
    const post = await fetchStatus(status.url, { signal: controller.signal });
    if (my !== runId) return;
    view.fetching = false;
    view.truncated = false;
    setBusy(false);
    await runText(post, my);
  } catch (error) {
    if (my !== runId) return;
    view.fetching = false;
    setBusy(false);
    if (error?.name === "AbortError") {
      view.stopped = true;
      setStatus("已停止");
      render();
      return;
    }
    view.error = fetchFailureMessage(error);
    setStatus(view.error.title);
    render();
  }
}

async function runText(post, my = ++runId) {
  view.post = {
    ...post,
    text: post.text.slice(0, MAX_CHARS),
  };
  view.truncated = post.text.length > MAX_CHARS;
  view.fetching = false;
  if (!getKey()) {
    view.needKey = true;
    view.mode = null;
    setBusy(false);
    setStatus("正文有了，还差密钥");
    render();
    reveal(false);
    return;
  }
  await runGrok(view.post, my);
}

async function runGrok(post, my = ++runId) {
  stopQuiet();
  const keptTruncated = view.truncated;
  resetView();
  view.post = post;
  view.truncated = keptTruncated;
  view.mode = "grok";
  view.needKey = false;
  const prefs = getPrefs();
  view.model = prefs.model;
  view.effort = prefs.effort;
  view.streaming = true;
  const controller = new AbortController();
  session.abort = controller;
  setBusy(true);
  setStatus("Grok 正在读…");
  reveal(true);
  let raw = "";
  try {
    const result = await streamExplanation({
      apiKey: getKey(),
      model: prefs.model,
      reasoningEffort: prefs.effort,
      messages: buildMessages({ post, vocab: prefs.vocab }),
      signal: controller.signal,
      onEvent(event) {
        if (my !== runId) return;
        if (event.type === "content" && event.text) {
          raw += event.text;
          view.raw = raw;
          view.sections = parseSections(raw);
          render();
        }
      },
    });
    if (my !== runId) return;
    view.finish = result.finish;
    view.streaming = false;
    view.raw = raw;
    view.sections = parseSections(raw);
    if (!raw.trim()) {
      view.error = {
        title: "Grok 没有返回正文",
        hint: "可以再试一次。如果一直这样，到密钥面板换一个模型 id。",
      };
      setStatus("没有返回正文");
    } else {
      saveCurrent();
      setStatus("解读完成");
    }
    render();
  } catch (error) {
    if (my !== runId) return;
    view.streaming = false;
    view.raw = raw;
    view.sections = parseSections(raw);
    if (error?.name === "AbortError") {
      view.stopped = Boolean(raw);
      setStatus("已停止");
      render();
      return;
    }
    view.error = explainFailure(error) || { title: "这次没有解读成", hint: "可以再试一次。" };
    setStatus(view.error.title);
    render();
  } finally {
    if (my === runId) {
      setBusy(false);
      session.abort = null;
    }
  }
}

async function onSubmit(event) {
  event.preventDefault();
  if (view.busy) {
    stop();
    return;
  }
  const classified = classifyInput(els.input.value);
  if (classified.kind === "empty") {
    toast("先贴上链接或英文");
    els.input.focus();
    return;
  }
  if (classified.kind === "profile") {
    const my = ++runId;
    stopQuiet();
    resetView();
    view.error = {
      title: "这是主页链接",
      hint: "请复制带有 /status/ 的那条帖子地址，或直接把英文贴进来。",
    };
    setStatus(view.error.title);
    reveal(true);
    return;
  }
  if (classified.kind === "url") {
    await runUrl(classified.status);
    return;
  }
  const post = {
    text: classified.text,
    authorName: "",
    handle: "",
    authorUrl: "",
    date: "",
    url: classified.status?.url || "",
    source: "paste",
    fictional: false,
    hasMedia: /pic\.twitter\.com|t\.co\//.test(classified.text),
  };
  await runText(post);
}

function syncPrefsForm() {
  const prefs = getPrefs();
  const known = MODELS.includes(prefs.model);
  els.model.value = known ? prefs.model : "custom";
  els.modelCustom.value = known ? "" : prefs.model;
  els.modelCustom.hidden = known;
  els.effort.value = prefs.effort;
  els.vocab.checked = prefs.vocab;
}

function chosenModel() {
  if (els.model.value === "custom") return els.modelCustom.value.trim() || DEFAULT_MODEL;
  return els.model.value || DEFAULT_MODEL;
}

function savePrefsFromForm() {
  setPrefs({
    model: chosenModel(),
    effort: els.effort.value,
    vocab: els.vocab.checked,
  });
}

function openKeyDialog() {
  els.keyInput.value = getKey();
  syncPrefsForm();
  els.keyDialog.showModal();
  els.keyInput.focus();
}

function saveKeyFromDialog() {
  const key = normalizeKey(els.keyInput.value);
  if (!key) {
    toast("密钥是空的");
    els.keyInput.focus();
    return;
  }
  const shouldRun = (pendingRun || view.needKey) && Boolean(view.post?.text);
  const post = view.post;
  setKey(key);
  savePrefsFromForm();
  pendingRun = false;
  reflectKey();
  els.keyDialog.close();
  toast(key.startsWith("xai-") ? "密钥只留在这台浏览器" : "已保存。xAI 的密钥通常以 xai- 开头");
  if (shouldRun && post?.text) runGrok(post);
}

function restore(id) {
  const item = getHistory().find((entry) => entry.id === id);
  if (!item) return;
  const my = ++runId;
  stopQuiet();
  resetView();
  view.post = item.post;
  view.sections = item.sections || {};
  view.mode = item.mode === "demo" ? "demo" : "grok";
  view.model = item.model || "";
  view.sampleId = item.sampleId || null;
  view.effort = getPrefs().effort;
  const showUrl = item.post?.url && !item.post.fictional && item.post.source !== "paste";
  els.input.value = showUrl ? item.post.url : item.post?.text || "";
  updateDetect();
  setStatus(view.mode === "demo" ? "这是之前的演示" : "这是之前的解读");
  if (els.historyDialog.open) els.historyDialog.close();
  reveal(true);
}

function bind() {
  els.themeButton.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
  });

  els.form.addEventListener("submit", onSubmit);
  els.input.addEventListener("input", updateDetect);
  els.input.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      els.form.requestSubmit();
    }
  });
  els.clearInput.addEventListener("click", () => {
    if (view.busy) stop();
    els.input.value = "";
    updateDetect();
    els.input.focus();
  });

  els.chips.addEventListener("click", (event) => {
    const button = event.target.closest("[data-sample]");
    if (!button) return;
    const sample = sampleById(button.dataset.sample);
    if (sample) playSample(sample);
  });

  els.readingWrap.addEventListener("click", (event) => {
    if (event.target.closest("#rerun")) {
      if (!view.post?.text) return;
      if (!getKey()) {
        pendingRun = true;
        openKeyDialog();
        return;
      }
      runGrok({ ...view.post });
      return;
    }
    if (event.target.closest("#open-key-inline")) {
      pendingRun = true;
      openKeyDialog();
      return;
    }
    const action = event.target.closest("[data-act]");
    if (!action) return;
    if (action.dataset.act === "copy-zh") copyText((view.sections.翻译 || "").trim());
    if (action.dataset.act === "copy-all") copyText(toMarkdown(view.post || {}, view.sections));
    if (action.dataset.act === "share") shareCurrent();
  });

  els.keyButton.addEventListener("click", () => {
    pendingRun = false;
    openKeyDialog();
  });
  els.keySave.addEventListener("click", saveKeyFromDialog);
  els.keyInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      saveKeyFromDialog();
    }
  });
  els.keyClose.addEventListener("click", () => els.keyDialog.close());
  els.historyClose.addEventListener("click", () => els.historyDialog.close());
  els.keyClear.addEventListener("click", () => {
    setKey("");
    els.keyInput.value = "";
    reflectKey();
    toast("这台浏览器里的密钥已清除");
  });
  els.model.addEventListener("change", () => {
    els.modelCustom.hidden = els.model.value !== "custom";
    if (!els.modelCustom.hidden) els.modelCustom.focus();
    savePrefsFromForm();
  });
  els.modelCustom.addEventListener("change", savePrefsFromForm);
  els.effort.addEventListener("change", savePrefsFromForm);
  els.vocab.addEventListener("change", savePrefsFromForm);
  els.keyDialog.addEventListener("close", () => {
    pendingRun = false;
  });
  els.keyDialog.addEventListener("click", (event) => {
    if (event.target === els.keyDialog) els.keyDialog.close();
  });

  els.historyButton.addEventListener("click", () => {
    renderHistoryList();
    els.historyDialog.showModal();
  });
  els.historyDialog.addEventListener("click", (event) => {
    if (event.target === els.historyDialog) els.historyDialog.close();
  });
  els.historyList.addEventListener("click", (event) => {
    const open = event.target.closest("[data-open]");
    if (open) {
      restore(open.dataset.open);
      return;
    }
    const del = event.target.closest("[data-del]");
    if (!del) return;
    removeHistory(del.dataset.del);
    renderHistoryList();
  });
  els.historyClear.addEventListener("click", () => {
    if (armHistory) {
      clearTimeout(armHistory);
      armHistory = 0;
      clearHistory();
      renderHistoryList();
      els.historyClear.textContent = "清除全部";
      toast("记录已清除");
      return;
    }
    els.historyClear.textContent = "再点一次，确认清除";
    armHistory = setTimeout(() => {
      armHistory = 0;
      els.historyClear.textContent = "清除全部";
    }, 4000);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && view.busy && !els.keyDialog.open && !els.historyDialog.open) stop();
  });
}

function boot() {
  const stored = getTheme();
  const theme = stored || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  applyTheme(theme, { persist: Boolean(stored) });
  renderChips();
  reflectKey();
  updateDetect();
  updateHistoryCount();
  bind();
  if (location.hash === "#how" && els.how) els.how.open = true;
  const demo = sampleById(new URLSearchParams(location.search).get("demo") || "");
  if (demo) playSample(demo);
}

boot();

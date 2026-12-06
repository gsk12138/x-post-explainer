/**
 * 把模型输出和帖子文本整理成可渲染、可复制的结构。
 * 这里没有网络请求，方便用 node:test 直接测。
 */

const ALIAS = new Map([
  ["总结", "总结"],
  ["一句话总结", "总结"],
  ["一句话", "总结"],
  ["翻译", "翻译"],
  ["中文翻译", "翻译"],
  ["解读", "解读"],
  ["拆开讲", "解读"],
  ["要点", "要点"],
  ["为什么值得看", "要点"],
  ["词汇", "词汇"],
  ["可以记下的词", "词汇"],
]);

export const SECTION_ORDER = ["总结", "翻译", "解读", "要点", "词汇"];

const SECTION_LABEL = {
  总结: "一句话总结",
  翻译: "中文翻译",
  解读: "拆开讲",
  要点: "为什么值得看",
  词汇: "可以记下的词",
};

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

export function markerKey(line) {
  const trimmed = line.trim();
  if (!trimmed) return null;
  let name = null;
  if (trimmed.startsWith("§")) name = trimmed.slice(1).trim();
  else {
    const heading = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (heading) name = heading[1].trim();
  }
  if (!name) return null;
  name = name.replace(/[：:]\s*$/, "").trim();
  return ALIAS.get(name) || null;
}

export function parseSections(raw) {
  const sections = {};
  let current = null;
  const buf = [];
  const flush = () => {
    if (!current) {
      buf.length = 0;
      return;
    }
    const text = buf.join("\n").trim();
    buf.length = 0;
    if (!text) return;
    sections[current] = sections[current] ? `${sections[current]}\n${text}` : text;
  };
  for (const line of String(raw || "").split(/\r?\n/)) {
    const key = markerKey(line);
    if (key) {
      flush();
      current = key;
    } else buf.push(line);
  }
  flush();
  return sections;
}

export function hasAnySection(sections) {
  return SECTION_ORDER.some((key) => sections && sections[key]);
}

export function parseItems(block) {
  if (!block) return [];
  const items = [];
  for (const line of block.split(/\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (match) items.push(match[1].trim());
    else if (items.length) items[items.length - 1] += ` ${trimmed}`;
    else items.push(trimmed);
  }
  return items;
}

/** 拆「说法 — 解释」。只切第一处分隔符，解释里还可以再出现破折号。 */
export function splitLead(item) {
  const match = String(item).match(/^(.+?)\s*(?:—|–|-{2,}|：|:)\s+(.+)$/);
  if (!match) return { term: cleanTerm(item), rest: "" };
  return {
    term: cleanTerm(match[1]),
    rest: match[2].trim(),
  };
}

function cleanTerm(term) {
  return String(term).replace(/^\*\*/, "").replace(/\*\*$/, "").replace(/^`|`$/g, "").trim();
}

export function inlineFormat(text) {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function paragraphs(text) {
  const blocks = String(text)
    .trim()
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (!blocks.length) return "";
  return blocks
    .map((part) => `<p>${inlineFormat(part).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function caret() {
  return '<span class="caret" aria-hidden="true"></span>';
}

function activeKey(sections) {
  let last = null;
  for (const key of SECTION_ORDER) {
    if (sections[key]) last = key;
  }
  return last;
}

export function readingHtml({ sections, raw, streaming }) {
  const parsed = sections || {};
  if (!hasAnySection(parsed)) {
    if (!raw) {
      return streaming
        ? `<div class="thinking"><p>Grok 正在读这条帖子</p><p class="thinking-sub">低推理档也会先想一下用词，译文接着就出来。</p></div>`
        : "";
    }
    return `<article class="block fallback"><header class="block-label"><span>解读</span></header><div class="prose">${paragraphs(raw)}${streaming ? caret() : ""}</div></article>`;
  }

  const current = streaming ? activeKey(parsed) : null;
  return SECTION_ORDER.map((key, index) => {
    const body = parsed[key];
    if (!body) return "";
    const label = SECTION_LABEL[key];
    const number = String(index + 1).padStart(2, "0");
    const showCaret = streaming && key === current;
    let inner = "";
    if (key === "总结") {
      inner = `<blockquote class="pull">${inlineFormat(body).replace(/\n/g, "<br>")}${showCaret ? caret() : ""}</blockquote>`;
    } else if (key === "翻译") {
      inner = `<div class="prose translation" lang="zh-Hans">${paragraphs(body)}${showCaret ? caret() : ""}</div>`;
    } else if (key === "解读") {
      inner = `<div class="notes">${parseItems(body)
        .map((item) => {
          const { term, rest } = splitLead(item);
          if (!rest) return `<div class="note is-prose"><p>${inlineFormat(item)}</p></div>`;
          return `<div class="note"><p class="note-term">${inlineFormat(term)}</p><p class="note-body">${inlineFormat(rest)}</p></div>`;
        })
        .join("")}${showCaret ? caret() : ""}</div>`;
    } else if (key === "要点") {
      inner = `<ul class="takes">${parseItems(body)
        .map((item) => `<li>${inlineFormat(item)}</li>`)
        .join("")}</ul>${showCaret ? caret() : ""}`;
    } else {
      inner = `<div class="vocabs">${parseItems(body)
        .map((item) => {
          const { term, rest } = splitLead(item);
          if (!rest) return `<article class="vocab"><p>${inlineFormat(item)}</p></article>`;
          return `<article class="vocab"><p class="vocab-term" lang="en">${inlineFormat(term)}</p><p class="vocab-rest">${inlineFormat(rest)}</p></article>`;
        })
        .join("")}${showCaret ? caret() : ""}</div>`;
    }
    return `<article class="block block-${key}"><header class="block-label"><span class="num">${number}</span><h3>${label}</h3></header>${inner}</article>`;
  }).join("");
}

export function toMarkdown(post, sections) {
  const lines = [];
  const who = [post?.authorName, post?.handle ? `@${post.handle}` : ""].filter(Boolean).join(" ");
  if (who) lines.push(who);
  if (post?.url) lines.push(post.url);
  if (post?.text) {
    lines.push("", "原文", post.text);
  }
  for (const key of SECTION_ORDER) {
    if (!sections?.[key]) continue;
    lines.push("", `## ${SECTION_LABEL[key]}`, sections[key]);
  }
  lines.push("", "— 帖解 · X 英文帖子中文解读器");
  return lines.join("\n").trim();
}

export function shareText(post, sections) {
  const parts = [];
  if (sections?.总结) parts.push(sections.总结.trim());
  if (sections?.翻译) parts.push(sections.翻译.trim());
  if (post?.url) parts.push(post.url);
  parts.push("用帖解读这条：https://gsk12138.github.io/x-post-explainer/");
  return parts.join("\n\n");
}

export function relativeTime(ts, now = Date.now()) {
  const diff = Math.max(0, now - ts);
  const min = Math.round(diff / 60000);
  if (min < 1) return "刚刚";
  if (min < 60) return `${min} 分钟前`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} 小时前`;
  const day = Math.round(hr / 24);
  if (day === 1) return "昨天";
  if (day < 7) return `${day} 天前`;
  return new Date(ts).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
}

export function wordCount(text) {
  const words = String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words.length;
}

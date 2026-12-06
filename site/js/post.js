/**
 * 从一条 x.com / twitter.com 状态链接里取出正文。
 * 用的是 X 的公开 oEmbed（publish.x.com），不需要密钥。
 * 2026-12-06 实测：响应会回显请求的 Origin，浏览器可以直接读。
 */

const STATUS_RE =
  /(?:https?:\/\/)?(?:www\.|mobile\.)?(?:twitter\.com|x\.com|fxtwitter\.com|vxtwitter\.com|fixupx\.com)\/(?:([A-Za-z0-9_]{1,15})|i(?:\/web)?)\/status(?:es)?\/(\d+)\/?(?:\?[^\s#]*)?(?:#[^\s]*)?/gi;

const PROFILE_RE =
  /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:twitter\.com|x\.com)\/([A-Za-z0-9_]{1,15})\/?$/i;

export class PostFetchError extends Error {
  constructor(code, status) {
    super(code);
    this.name = "PostFetchError";
    this.code = code;
    this.status = status || 0;
  }
}

export function findStatus(input) {
  const source = String(input || "");
  STATUS_RE.lastIndex = 0;
  const match = STATUS_RE.exec(source);
  if (!match) return null;
  const user = match[1] || null;
  const id = match[2];
  const url = user ? `https://x.com/${user}/status/${id}` : `https://x.com/i/status/${id}`;
  return { id, user, url, raw: match[0] };
}

export function classifyInput(input) {
  const text = String(input || "").trim();
  if (!text) return { kind: "empty" };
  const status = findStatus(text);
  if (!status) {
    PROFILE_RE.lastIndex = 0;
    if (PROFILE_RE.test(text)) return { kind: "profile" };
    return { kind: "text", text };
  }
  const outside = text.replace(status.raw, "").trim();
  if (outside.length < 15) return { kind: "url", status };
  return { kind: "text", text, status };
}

export function decodeEntities(value) {
  return String(value)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

export function handleFromAuthorUrl(url) {
  if (!url) return "";
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean);
    const handle = parts[0] || "";
    if (!/^[A-Za-z0-9_]{1,15}$/.test(handle)) return "";
    return handle;
  } catch {
    return "";
  }
}

export function extractTweetHtml(html) {
  const source = String(html || "");
  const paragraph = source.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i);
  let text = "";
  if (paragraph) {
    const withBreaks = paragraph[1].replace(/<br\s*\/?>/gi, "\n");
    const noTags = withBreaks.replace(/<[^>]+>/g, "");
    text = decodeEntities(noTags)
      .replace(/\u00a0/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim();
  }
  const after = source.split(/<\/p>/i)[1] || "";
  const handleMatch = after.match(/@([A-Za-z0-9_]{1,15})/);
  const anchors = [...after.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)];
  const date = anchors.length ? decodeEntities(anchors[anchors.length - 1][1]).replace(/<[^>]+>/g, "").trim() : "";
  return {
    text,
    handle: handleMatch ? handleMatch[1] : "",
    date,
  };
}

export function linkify(text) {
  const escaped = String(text || "")
    .replace(/[&<>"']/g, (ch) => {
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
    })
    .replace(/\n/g, "<br>");
  return escaped.replace(
    /(?:https?:\/\/[^\s<]+|(?:pic\.twitter\.com|t\.co)\/[A-Za-z0-9]+)/g,
    (token) => {
      const href = token.startsWith("http") ? token : `https://${token}`;
      return `<a href="${href}" target="_blank" rel="noopener noreferrer">${token}</a>`;
    },
  );
}

export function fetchFailureMessage(error) {
  if (error?.name === "TimeoutError" || error?.code === "network") {
    return {
      title: "没能连上 X 的公开接口",
      hint: "正文是从 publish.x.com/oembed 抓的，不需要密钥。这次浏览器没拿到它（网络、拦截或超时都有可能）。把英文贴到输入框里，解读不依赖这次抓取。",
    };
  }
  if (error?.code === "not-found") {
    return {
      title: "没有抓到这条帖",
      hint: "它可能已删除、账号不公开，或链接不是一条具体帖子。复制英文正文贴过来就行。",
    };
  }
  if (error?.code === "empty") {
    return {
      title: "接口有回复，但没有正文",
      hint: "oEmbed 的格式有时会变。请直接粘贴英文原文。",
    };
  }
  const status = error?.status ? `（HTTP ${error.status}）` : "";
  return {
    title: `抓取没有成功${status}`,
    hint: "把英文正文贴到输入框里即可，后面的解读不看这次抓取。",
  };
}

export async function fetchStatus(statusUrl, { timeoutMs = 12000 } = {}) {
  const endpoint = new URL("https://publish.x.com/oembed");
  endpoint.searchParams.set("url", statusUrl);
  endpoint.searchParams.set("omit_script", "true");
  let response;
  try {
    response = await fetch(endpoint, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error?.name === "TimeoutError") throw new PostFetchError("network");
    throw new PostFetchError("network");
  }
  const type = response.headers.get("content-type") || "";
  if (!response.ok || !type.includes("json")) {
    throw new PostFetchError(response.status === 404 ? "not-found" : "http", response.status);
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new PostFetchError("http", response.status);
  }
  const extracted = extractTweetHtml(data.html || "");
  if (!extracted.text) throw new PostFetchError("empty");
  const handle = extracted.handle || handleFromAuthorUrl(data.author_url);
  return {
    text: extracted.text,
    authorName: data.author_name || "",
    authorUrl: data.author_url || (handle ? `https://x.com/${handle}` : ""),
    handle,
    date: extracted.date || "",
    url: (data.url || statusUrl || "").replace(/\\/g, ""),
    source: "oembed",
    fictional: false,
    hasMedia: /pic\.twitter\.com|t\.co\//.test(extracted.text),
  };
}

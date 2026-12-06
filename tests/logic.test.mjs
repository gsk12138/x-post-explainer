import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  escapeHtml,
  parseSections,
  hasAnySection,
  splitLead,
  readingHtml,
  toMarkdown,
  relativeTime,
  shareText,
} from "../site/js/format.js";
import {
  classifyInput,
  extractTweetHtml,
  findStatus,
  handleFromAuthorUrl,
} from "../site/js/post.js";
import {
  buildMessages,
  explainFailure,
  normalizeKey,
  parseSseLine,
  pushSse,
  requestBody,
} from "../site/js/grok.js";
import { SAMPLES } from "../site/js/samples.js";

test("status links are recognized, including mirrors and query strings", () => {
  const karpathy = findStatus("https://x.com/karpathy/status/1617979122625712128?s=20");
  assert.equal(karpathy.user, "karpathy");
  assert.equal(karpathy.id, "1617979122625712128");
  assert.equal(karpathy.url, "https://x.com/karpathy/status/1617979122625712128");

  const mobile = findStatus("https://mobile.twitter.com/jack/status/20");
  assert.equal(mobile.url, "https://x.com/jack/status/20");

  const fx = findStatus("https://fxtwitter.com/Interior/status/507185938620219395");
  assert.equal(fx.user, "Interior");

  const web = findStatus("https://twitter.com/i/web/status/20");
  assert.equal(web.user, null);
  assert.equal(web.url, "https://x.com/i/status/20");

  const bare = findStatus("x.com/jack/status/20");
  assert.equal(bare.id, "20");
  assert.equal(findStatus("hello there"), null);
});

test("classifyInput separates a bare link, a profile, and pasted prose", () => {
  assert.equal(classifyInput("  ").kind, "empty");
  assert.equal(classifyInput("https://x.com/karpathy").kind, "profile");
  const url = classifyInput("https://x.com/jack/status/20?ref_src=twsrc%5Etfw");
  assert.equal(url.kind, "url");
  assert.equal(url.status.id, "20");
  const prose = classifyInput("ngl this preprint is unhinged https://x.com/jack/status/20 and then a lot more english text");
  assert.equal(prose.kind, "text");
  assert.equal(prose.status.id, "20");
  assert.equal(classifyInput("just setting up my twttr").kind, "text");
});

test("oEmbed html becomes plain text, with entities and the date", () => {
  const fixture = JSON.parse(readFileSync(new URL("./fixtures/interior-oembed.json", import.meta.url)));
  const extracted = extractTweetHtml(fixture.html);
  assert.equal(
    extracted.text,
    "Happy 50th anniversary to the Wilderness Act! Here's a great wilderness photo from @YosemiteNPS. #Wilderness50 pic.twitter.com/HMhbyTg18X",
  );
  assert.equal(extracted.handle, "Interior");
  assert.equal(extracted.date, "September 3, 2014");
  assert.equal(handleFromAuthorUrl(fixture.author_url), "Interior");

  const multiline = extractTweetHtml('<blockquote><p lang="en">R&amp;D<br>line two</p>&mdash; Ada (@ada) <a href="https://x.com/ada/status/1">May 1</a></blockquote>');
  assert.equal(multiline.text, "R&D\nline two");
  assert.equal(multiline.handle, "ada");
  assert.equal(multiline.date, "May 1");
});

test("section markers survive headings, and model html is escaped", () => {
  const raw = "好的\n## 一句话总结\n先看懂再站队。\n§翻译\n今天的时间线糊了。\n§解读\n- **cooked** — 乱套了。\n§要点\n1. 前半是围观。\n§词汇\n- mid — 平庸；形容词；The plot is mid.（剧情平平。）";
  const sections = parseSections(raw);
  assert.equal(sections.总结, "先看懂再站队。");
  assert.equal(sections.翻译, "今天的时间线糊了。");
  assert.equal(splitLead("**cooked** — 乱套了。").term, "cooked");
  assert.equal(splitLead("mid — 平庸；形容词；The plot is mid.（剧情平平。）").rest.startsWith("平庸"), true);
  const html = readingHtml({ sections, raw, streaming: false });
  assert.match(html, /一句话总结/);
  assert.doesNotMatch(html, /<script/i);
  const hostile = readingHtml({
    sections: { 总结: '<img src=x onerror="alert(1)">' },
    raw: "",
    streaming: false,
  });
  assert.match(hostile, /&lt;img/);
  assert.doesNotMatch(hostile, /<img/);
  assert.equal(hasAnySection({}), false);
});

test("every demo sample fills all five sections", () => {
  assert.equal(SAMPLES.length, 4);
  for (const sample of SAMPLES) {
    const sections = parseSections(sample.output);
    for (const key of ["总结", "翻译", "解读", "要点", "词汇"]) {
      assert.ok(sections[key], `${sample.id} missing ${key}`);
    }
    assert.equal(sample.output.includes(sample.post.text), false);
    const markdown = toMarkdown(sample.post, sections);
    assert.match(markdown, new RegExp(sections.总结));
    assert.equal(JSON.stringify(sample).includes("xai-"), false);
  }
});

test("sse frames can be split across chunks and ignore reasoning text", () => {
  const part = 'data: {"choices":[{"delta":{"reasoning_content":"hmm"},"index":0}]}\n\n';
  const mid = 'data: {"choices":[{"delta":{"content":"§总"},"finish_reason":null}]}\n\ndata: {"choices":[{"del';
  const rest = 'ta":{"content":"结\\n好。"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n';
  let buffer = "";
  const events = [];
  for (const chunk of [part, mid, rest]) {
    const pushed = pushSse(buffer, chunk);
    buffer = pushed.rest;
    events.push(...pushed.events);
  }
  assert.equal(events[0].reasoning, "hmm");
  assert.equal(events[0].content, "");
  assert.equal(events.map((event) => event.content).join(""), "§总结\n好。");
  assert.equal(events.at(-1).done, true);
  assert.equal(events[2].finish, "stop");
  assert.equal(parseSseLine("event: ping"), null);
  assert.equal(parseSseLine("data: [DONE]").done, true);
});

test("grok request is chat completions, low effort, and does not carry penalties or the key", () => {
  const messages = buildMessages({
    post: { text: "ship it", authorName: "Ada", handle: "ada", url: "https://x.com/ada/status/1" },
    vocab: false,
  });
  assert.match(messages[0].content, /§总结/);
  assert.match(messages[1].content, /ship it/);
  assert.match(messages[1].content, /词汇/);
  assert.equal(JSON.stringify(messages).includes("xai-"), false);
  const body = requestBody({ model: "grok-4.7", reasoningEffort: "low", messages });
  assert.equal(body.model, "grok-4.7");
  assert.equal(body.stream, true);
  assert.equal(body.reasoning_effort, "low");
  assert.equal(body.temperature, 0.4);
  assert.equal("stop" in body, false);
  assert.equal("frequency_penalty" in body, false);
  assert.equal("presence_penalty" in body, false);
});

test("keys are normalized and failures are explained in Chinese", () => {
  assert.equal(normalizeKey('  Bearer "xai-abc def"  '), "xai-abcdef");
  assert.equal(normalizeKey("xai-plain"), "xai-plain");
  const network = explainFailure(Object.assign(new TypeError("Failed to fetch"), {}));
  assert.match(network.title, /浏览器/);
  assert.match(network.hint, /代理/);
  const denied = explainFailure(Object.assign(new Error("Incorrect API key"), { status: 401, detail: "Incorrect API key" }));
  assert.match(denied.title, /密钥/);
  const quota = explainFailure(Object.assign(new Error("rate limit"), { status: 429, detail: "rate limit" }));
  assert.match(quota.title, /额度/);
  assert.equal(explainFailure(Object.assign(new Error("stop"), { name: "AbortError" })), null);
});

test("relative time and share text stay short", () => {
  const now = Date.parse("2026-12-06T10:00:00Z");
  assert.equal(relativeTime(now - 20_000, now), "刚刚");
  assert.equal(relativeTime(now - 5 * 60_000, now), "5 分钟前");
  assert.equal(relativeTime(now - 26 * 60 * 60_000, now), "昨天");
  const text = shareText({ url: "https://x.com/jack/status/20" }, { 总结: "第一帖。", 翻译: "刚搭好。" });
  assert.match(text, /第一帖/);
  assert.match(text, /gsk12138\.github\.io/);
});

test("html escape covers quotes", () => {
  assert.equal(escapeHtml(`<>&"'`), "&lt;&gt;&amp;&quot;&#39;");
});

# 帖解 · X 英文帖子中文解读器

**[打开线上版](https://gsk12138.github.io/x-post-explainer/)** · 不用密钥也能看：[实验室黑话演示](https://gsk12138.github.io/x-post-explainer/?demo=lab)

把 X（推特）上的英文帖子读成用得上的中文：一句人话总结、自然翻译、俚语和黑话拆开讲、为什么值得看，以及几个可以记下的词。写给读英文帖会卡壳的人——作者是化工专业的学生，编程也在入门。

![首页。贴链接或英文，也可以先点一条演示](screenshots/desktop.png)

![解读结果。左边是原文，右边是总结、翻译和拆开的说法](screenshots/result.png)

![手机上的同一条演示](screenshots/mobile.png)

![深色外观下的要点和词汇](screenshots/dark.png)

## 它做什么

- 贴一条 `x.com` 或 `twitter.com` 的帖子链接，页面先把正文抓回来。抓不到（删了、私密、或者网络拦住了）就改贴英文，后面照样能解读。
- 用你自己的 Grok 密钥生成中文。流式输出，边写边出现。
- 没有密钥时，四条演示可以立刻看完一整页解读，不调用接口，也不消耗额度。其中两条是为演示写的英文，页面上会标明；另外两条是真实公开帖（Karpathy 的那一句，和 Jack 的第一帖）。
- 记录留在这台浏览器里，可以复制译文、复制全部，或用系统分享。
- 浅色 / 深色，手机上也能用。

## 怎么用

1. 打开 [线上版](https://gsk12138.github.io/x-post-explainer/)。想先看效果，点「实验室黑话」或「时间线在吵什么」。
2. 要解读自己的帖子：到 [console.x.ai](https://console.x.ai/) 新建一把 API 密钥，在页面右上角「密钥」里贴上，保存在这台浏览器。
3. 粘贴帖子链接，或直接粘贴英文，按「解读这篇」。手机上同样。`Ctrl` / `⌘` + `Enter` 也可以发送。
4. 读完可以复制。换手机或清除站点数据之后，记录和密钥都会消失，这是故意的。

链接格式例如 `https://x.com/karpathy/status/1617979122625712128`。主页链接不行，地址里需要有 `/status/`。`twitter.com`、`mobile.twitter.com`、`fxtwitter.com` 也可以。

## 它如何使用 Grok

解读请求从浏览器直接发到 xAI，不经过这个网站的服务器——这个仓库部署出去就是一组静态文件。

| | |
| --- | --- |
| 接口 | `POST https://api.x.ai/v1/chat/completions` |
| 模型 | 默认 `grok-4.7`（2026 年 11 月文档中的旗舰；面板里可以改成 `grok-4.6`、`grok-4.5`，或自己填 id） |
| 协议 | OpenAI 兼容的 Chat Completions，`stream: true` |
| 推理档 | 默认 `reasoning_effort: "low"`。翻译和讲梗用得到；档位越高越慢，也更费额度 |
| 密钥 | 只放在 `localStorage` 的 `tiexie.apiKey.v1`。请求头是 `Authorization: Bearer …`，不会写进提示词，也不会进解读记录 |

2026 年 12 月 6 日用 `Origin: https://gsk12138.github.io` 实测：`OPTIONS` 预检返回 `access-control-allow-origin: *`、`access-control-allow-headers: *`，不带有效密钥的 `POST` 也能把错误 JSON 读回来（`Incorrect API key`）。所以静态页面可以直连。请不要把密钥填进来路不明的「跨域代理」，那会把密钥交给别人。

如果以后浏览器被校园网或公司代理拦住，页面会用中文说明。那时需要的是你自己的同源代理，而不是公共代理。

模型 id 以 [xAI 模型文档](https://docs.x.ai/docs/models) 为准。Chat Completions 在文档里已标记为较旧的接口；这个页面仍用它，因为它就是 OpenAI 兼容的那一种，浏览器里好接，也支持流式输出。

## 帖子正文从哪来

公开的 oEmbed，不需要 X 的密钥：

`https://publish.x.com/oembed?omit_script=true&url=…`

同一天实测，`publish.twitter.com/oembed` 会 301 到上面这个地址，两者都会回显请求的 `Origin`，所以页面里的 `fetch` 能读到 JSON。正文在返回的 `html` 里，作者名在 `author_name`。它不提供点赞数；图片通常只是 `pic.twitter.com` 短链，解读依据是文字。

删掉的帖、不公开的账号、或者标记格式变了，都会退回到「请把英文贴过来」。

## 密钥与隐私

- 仓库里没有任何密钥。不要把密钥写进代码或提交记录。
- 密钥出现在你自己的浏览器发给 `api.x.ai` 的请求里。用你自己的钥匙，用完在公共电脑上点「清除密钥」。
- 调用计入你的 xAI 用量。演示模式不调用。
- 历史最多 30 条，只在这台浏览器。

## 本地打开

```bash
python3 -m http.server 4173 --directory site
```

浏览器打开 `http://127.0.0.1:4173/`。不要用 `file://` 打开，模块脚本和接口请求都需要一个 http 来源。

```bash
npm test          # 解析、oEmbed 样本、请求体，不联网
npm run verify    # 需要本机 Chrome。演示、真实 oEmbed、以及用假响应模拟的 Grok 流式输出
```

`verify` 只在开发时用，依赖 `puppeteer-core` 和已安装的 Chrome，不下载浏览器。

## 部署

推到 `main` 后，[GitHub Actions](.github/workflows/pages.yml) 会把 `site/` 发到 GitHub Pages。线上地址是：

https://gsk12138.github.io/x-post-explainer/

如果 Actions 跑完了站点仍然打不开，仓库管理员需要在 GitHub 上点一次：

1. 打开仓库的 **Settings → Pages**。
2. **Build and deployment** 的 **Source** 选 **GitHub Actions**（不要选 Deploy from a branch）。
3. 若 **Settings → Actions → General** 里 Actions 是关闭的，改成允许运行。
4. 若 **Settings → Environments** 里 `github-pages` 在等批准，批准这一次部署。

然后在 **Actions** 里重跑 “Deploy GitHub Pages”，或再推一次 `main`。Source 设成 GitHub Actions 之后，之后每次推到 `main` 都会重新部署。

---

## English

**[Live site](https://gsk12138.github.io/x-post-explainer/)** · [Demo, no key](https://gsk12138.github.io/x-post-explainer/?demo=lab)

帖解 (Tiě jiě, “read the post”) turns an English post on X into Chinese you can actually use: a one-line summary, a natural translation, the slang and jargon pulled apart, why the post is worth reading, and a few words worth keeping. It is a reading tool for a chemical-engineering student who is still new to programming and gets stuck on English posts.

Paste an `x.com` or `twitter.com` status URL, or paste the English yourself. A link is fetched in the browser from X’s public oEmbed endpoint (`https://publish.x.com/oembed`), which needs no X API key. Checked on 6 December 2026: the endpoint echoes the page’s `Origin`, so a static page can read it. If the post is gone, private, or the markup changes, the page asks for the text instead.

The explanation is Grok, through the xAI API:

- `POST https://api.x.ai/v1/chat/completions`
- model `grok-4.7` by default (the flagship id in the docs as of November 2026; `grok-4.6` and `grok-4.5` are in the menu)
- OpenAI-compatible chat completions, `stream: true`
- `reasoning_effort: "low"` so a translation does not wait on a long reasoning pass

The same day, a browser-style preflight and a `POST` without a valid key both returned `access-control-allow-origin: *`. The page therefore calls `api.x.ai` directly. The key lives only in `localStorage` (`tiexie.apiKey.v1`). It is not in this repository, not in the prompt, and not in the saved history. Do not send it through a public CORS proxy; that proxy would see the key. Usage is billed to the key’s own xAI account.

Four demos run with no key and no request. Two are written for the page and labeled as such. Two are real public posts: Andrej Karpathy’s “The hottest new programming language is English”, and Jack Dorsey’s first post.

To run it locally, serve the `site/` directory over HTTP (not `file://`) and open the index. `npm test` checks parsing and the request shape. `npm run verify` drives Chrome through the demo, a live oEmbed fetch, and a mocked Grok stream.

GitHub Actions deploys `site/` to GitHub Pages from `main`. If the live URL stays down after a green workflow, a repo admin needs to set **Settings → Pages → Source** to **GitHub Actions**, allow Actions if they are disabled, and approve the `github-pages` environment if it is waiting.

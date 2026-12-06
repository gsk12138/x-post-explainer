/**
 * 演示模式的预写解读。没有密钥、不请求 Grok 也能看完一整页。
 * fictional: true 的英文是为这个页面写的，不是某人的真实帖子。
 * fictional: false 的正文与公开 oEmbed 一致（2026-12-06 核对）。
 */

const LAB_TEXT = `ngl this preprint is unhinged in the best way. they fine-tuned a tiny model on lab notebooks and it caught a stoichiometry goof our group shipped last month. not AGI, please touch grass if you think it is — but RAG over our ELN plus a tiny verifier beat throwing a 70B at it. paper drops Friday. star the repo if you live in this mess. iykyk`;

const TIMELINE_TEXT = `the timeline is so cooked today. someone ratio'd a VC thread about "10x engineers" and the replies are just "skill issue" and "touch grass". meanwhile my PR has been LGTM'd for 6 hours and still isn't merged. ship it or I'm logging off. this app is mid.`;

const LAB_OUTPUT = `§总结
小模型查出了实验记录里的配平错误，作者觉得这比硬上大模型靠谱。
§翻译
说真的，这篇预印本「野」得刚好。他们拿实验记录把一个很小的模型微调了一下，结果抓到我们组上个月已经交出去的一个化学计量错误。这不是通用人工智能——谁要觉得是，先去外面接触一下现实。在电子实验记录上做检索，再加一个很小的校验器，比直接砸一个 700 亿参数的模型更管用。论文周五放出。如果你也泡在这种乱局里，给仓库点个星。懂的都懂。
§解读
- **ngl** — not gonna lie。先垫一句「说真的 / 我不装了」，后面通常是真心话。
- **unhinged in the best way** — unhinged 字面是「合页掉了、失控」。网上常用来夸一件事又疯又好，所以是褒义的「野、敢」。
- **preprint** — 预印本。还没走完期刊审稿就先公开的论文，科研讨论里经常先出现的是它。
- **fine-tuned** — 微调。拿一个已经训练好的模型，再用自己的数据继续练一小段。
- **lab notebooks** — 实验记录。这里和后面的 ELN 是一回事的两面：纸上或系统里记下的配方、步骤和现象。
- **stoichiometry goof** — stoichiometry 是化学计量，也就是配平和投料比。goof 是小失误，不是爆炸那种事故。
- **shipped** — 软件圈把「交付出去」说成 ship。这里是结果上个月已经交出去了。
- **AGI** — Artificial General Intelligence，通用人工智能。作者在降温：能抓错不等于 AGI。
- **touch grass** — 字面「去摸摸草」。催人离开屏幕、别想太多。
- **RAG** — Retrieval-Augmented Generation，检索增强生成。先从资料里找出相关片段，再让模型据此回答。
- **ELN** — Electronic Lab Notebook，电子实验记录本。化工和化学实验室用来记实验的系统。
- **verifier** — 校验器。专门检查答案对不对的小程序或小模型，不负责自由发挥。
- **throwing a 70B at it** — B 是 billion，70B 大约是 700 亿参数。这句的意思是「拿一个大模型往问题上砸」，暗示又贵又不一定对症。
- **paper drops Friday** — drop 在这里是「放出、上线」，不是掉在地上。周五发论文。
- **star the repo** — 在 GitHub 上给代码仓库点 Star，算收藏和关注。
- **iykyk** — if you know, you know。懂的都懂，故意不把圈内语境铺开。
§要点
- 作者的判断很具体：小模型，加上实验记录检索和一个校验器，抓配平错误好过盲目使用超大模型。
- shipped 说明这个错误已经随着上次成果流出去了，所以他们才觉得这件事有用。
- 这是一条预告帖。想看方法和数据，要等周五的论文，而不是在评论里找全文。
- 化工学生可以先把 stoichiometry、ELN 当成自己的词，把 RAG、70B、fine-tune 当成阅读时的路标，不必先学完机器学习。
§词汇
- ngl — 说真的；缩写；Ngl, the lab report took all night.（说真的，实验报告写了一整夜。）
- stoichiometry — 化学计量；名词；Check the stoichiometry before you scale the reaction.（放大反应前先核对计量比。）
- preprint — 预印本；名词；I read the preprint because the journal version is not out.（期刊版还没出，我先读了预印本。）
- fine-tune — 微调；动词；They fine-tuned the model on their own lab notes.（他们用自己的实验记录微调了模型。）
- ship — 交付、发出去；动词；We shipped the draft to the advisor on Monday.（我们周一把草稿交给了导师。）
- touch grass — 去接触现实；动词短语；If the simulation disagrees with the plant, touch grass and check a gauge.（模拟和现场对不上，就去看看真实仪表。）`;

const TIMELINE_OUTPUT = `§总结
今天时间线很吵，作者真正烦的是代码审过了却还没合并。
§翻译
今天的时间线彻底糊了。有人把一条风险投资人关于「10 倍工程师」的串文给 ratio 了，底下回复清一色是「技术不行」和「出去摸摸草」。与此同时，我的拉取请求被点了「可以合」已经六个小时，还是没合进去。要么现在合，要么我下线。这应用也就那样。
§解读
- **timeline** — 时间线，就是 X 首页那条不停刷新的帖子流，不是项目进度表。
- **cooked** — 字面是「煮熟了」。俚语里指完蛋了、乱套了，可以是抱怨，也可以是看戏。
- **ratio'd** — ratio 原意是比率。在 X 上，如果评论和转发的声势压过点赞，就说这条被 ratio 了：围观的人多数不买账。
- **VC** — venture capitalist，风险投资人。thread 是串文，一个人连着发的一组帖，或底下拉得很长的讨论。
- **10x engineers** — 「十倍工程师」。硅谷用来吹产出是普通人十倍的程序员，很多人觉得这个说法浮夸。
- **skill issue** — 字面「技术问题」。实际常是一句嘲讽：搞砸了是因为你不行。不一定是认真的技术分析。
- **touch grass** — 去接触现实，别在网上较劲。这里是回复里的口头禅。
- **PR** — pull request。编程语境里是「请求把代码合进主分支」，不是公关 Public Relations。
- **LGTM** — looks good to me。代码审查里的「我看可以」。点了还不等于已经合并。
- **merged** — 合进主分支。审过和合上是两件事，作者卡的就是这一步。
- **ship it** — 别再磨了，发出去。这里是在催人按合并。
- **logging off** — 下线。带一点「我不看了」。
- **mid** — 字面「中等」。网上用来嫌弃：不好不坏、没劲。比 bad 轻，比 good 嘲。
§要点
- 前半段是在描述今天 X 上的吵架，不是作者自己的项目。
- 后半段才是诉求：审查通过了六个小时，合并还没发生。
- 读这种帖不用站队。先把平台俚语和具体请求分开。
- 刚学编程的话，PR、LGTM、merge、ship 会在开源和实习里反复出现，值得单独记住。
§词汇
- ratio — 在 X 上指帖子被多数人反对；动词；The announcement got ratio'd within an hour.（公告一小时内就被评论压过去了。）
- pull request — 拉取请求；名词；I opened a pull request for the unit conversion fix.（我为这个单位换算的修改开了一个拉取请求。）
- LGTM — 我看可以；缩写；Two reviewers already said LGTM.（已经有两位审查者说可以合。）
- mid — 平庸、没劲；形容词；The plot is mid, but the footage of the plant is great.（剧情平平，但厂区的画面很好。）`;

const KARPATHY_OUTPUT = `§总结
Karpathy 说，眼下最热的编程语言其实是英语。
§翻译
眼下最热的编程语言，是英语。
§解读
- **hottest** — 不是温度。口语里 hot 表示正当红、最被人追捧，hottest 就是「眼下最热的」。
- **programming language** — 字面是 Python 那种编程语言。这里的判断是：你把需求用英语说清楚，模型就能把程序写出来，英语因此扮演了编程语言的角色。
- **这句话后来的用法** — 帖子本身没有缩写。它在 2023 年 1 月 24 日由 Andrej Karpathy 发出。他是 OpenAI 的创始成员之一，也曾在 Tesla 做计算机视觉。这句话之后成了 AI 圈的口头禅，人们讨论「用自然语言指挥计算机」时还会再引用它。它说的是一种趋势，不是「英语课可以替代编程课」。
§要点
- 全文只有一句，份量在语境里：能把要求讲清楚的人，开始可以直接做出软件。
- 转发的人多半是在表态认同这个趋势，帖子本身不附带教程。
- 对编程初学者，这不是劝你不学语法。英文表达、读文档、看报错，会变成一项实际技能。
§词汇
- hottest — 最热门的；形容词最高级；This is the hottest topic in our lab meeting.（这是组会上最热的话题。）
- programming language — 编程语言；名词；Python is the programming language our group uses for data.（我们组用 Python 处理数据。）`;

const JACK_OUTPUT = `§总结
这是 Twitter 的第一帖：Jack 说自己刚把 twttr 搭起来。
§翻译
刚把我的 twttr 搭好。
§解读
- **just setting up** — 刚装好、刚开通。后来变成一个梗：换头像、开新号时，常有人模仿 "just setting up my ..."。
- **twttr** — Twitter 最早的拼法，故意拿掉元音，和当年 Flickr 那类网站名是同一股风。不是拼写错误，也不是作者英语差。
- **my twttr** — 「我的这个服务」。2006 年 3 月 21 日，联合创始人 Jack Dorsey 用这句当整站的第一帖。
§要点
- 正文几乎没有信息量。它被记住，是因为「第一帖」这个位置。
- 再看到 just setting up my ___，多半是在玩这个梗，不是真的在报备安装进度。
- 读老帖时，奇怪的拼写常常是品牌，先别当成笔误。
§词汇
- set up — 搭建、开通；动词短语；I set up a new notebook for the experiment.（我为这个实验开了一本新记录。）
- twttr — Twitter 的早期拼法；专名；The first post just says twttr, without the vowels.（第一帖写的是 twttr，没有那些元音。）`;

export const SAMPLES = [
  {
    id: "lab",
    chip: "实验室黑话",
    kicker: "演示文稿",
    blurb: "缩写、模型和实验记录叠在一起",
    fill: LAB_TEXT,
    post: {
      text: LAB_TEXT,
      authorName: "演示文稿",
      handle: "",
      authorUrl: "",
      date: "",
      url: "",
      source: "sample",
      fictional: true,
      hasMedia: false,
    },
    output: LAB_OUTPUT,
  },
  {
    id: "timeline",
    chip: "时间线在吵什么",
    kicker: "演示文稿",
    blurb: "ratio、PR、LGTM 这些时间线上的词",
    fill: TIMELINE_TEXT,
    post: {
      text: TIMELINE_TEXT,
      authorName: "演示文稿",
      handle: "",
      authorUrl: "",
      date: "",
      url: "",
      source: "sample",
      fictional: true,
      hasMedia: false,
    },
    output: TIMELINE_OUTPUT,
  },
  {
    id: "karpathy",
    chip: "Karpathy 那一句",
    kicker: "真实公开帖",
    blurb: "六个词，背后是一整段圈内语境",
    fill: "https://x.com/karpathy/status/1617979122625712128",
    post: {
      text: "The hottest new programming language is English",
      authorName: "Andrej Karpathy",
      handle: "karpathy",
      authorUrl: "https://x.com/karpathy",
      date: "January 24, 2023",
      url: "https://x.com/karpathy/status/1617979122625712128",
      source: "sample",
      fictional: false,
      hasMedia: false,
    },
    output: KARPATHY_OUTPUT,
  },
  {
    id: "jack",
    chip: "第一条推文",
    kicker: "真实公开帖",
    blurb: "twttr 不是拼错，是 2006 年的第一帖",
    fill: "https://x.com/jack/status/20",
    post: {
      text: "just setting up my twttr",
      authorName: "jack",
      handle: "jack",
      authorUrl: "https://x.com/jack",
      date: "March 21, 2006",
      url: "https://x.com/jack/status/20",
      source: "sample",
      fictional: false,
      hasMedia: false,
    },
    output: JACK_OUTPUT,
  },
];

export function sampleById(id) {
  return SAMPLES.find((sample) => sample.id === id) || null;
}

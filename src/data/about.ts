// 关于我们页（P-03）的文字和底部的四项事实。照抄 design/copy.md「子页面 · 关于我们」，不要改写。

/** 设计稿 screens/page-about.html 的 <title> */
export const ABOUT_TITLE = 'ClinkAI 关于我们';

/**
 * 手机上的大标题，一项一行（design/screens-mobile/page-about.html）。字和桌面一样：WHO / WE ARE，
 * 后面跟一个平面的句号
 */
export const ABOUT_PHONE_HEADING = ['WHO', 'WE ARE'] as const;

/** 六行清单的无障碍名称（design/screens/page-about.html；手机稿写成了「全案的六层」，设计侧在 #95 确认是稿子写错了） */
export const ABOUT_ROWS_LABEL = '我们做的六件事';

/** 大标题下面的介绍；也是这一页的描述 */
export const ABOUT_INTRO =
  'ClinkAI 是一支帮品牌做海外市场的增长团队，策略、品牌、广告、达人、内容、结论都自己做。自己做了两个 AI 工具：一个测广告，一个管达人合作。';

// ---------- 【待填】 ----------
// 四项都在 design/copy.md 末尾的清单里，要用户给真实信息：成立年份、团队人数、
// 办公城市、投放平台（以实际在投的为准）。**不要自己编。**
// 没补齐（还有 null）之前，页面上这一块整块隐藏，不留占位字样；四项都补齐了才显示。
// 补齐时只改这里的 ABOUT_FACTS。

export const ABOUT_FACT_LABELS = {
  founded: '成立',
  team: '团队',
  office: '办公地',
  platforms: '投放平台',
} as const;

export type AboutFactKey = keyof typeof ABOUT_FACT_LABELS;

export type AboutFacts = Readonly<Record<AboutFactKey, string | null>>;

export const ABOUT_FACTS: AboutFacts = {
  founded: null,
  team: null,
  office: null,
  platforms: null,
};

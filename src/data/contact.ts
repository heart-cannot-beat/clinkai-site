// 预约沟通页（P-04）的文字、待填项、提交时的提示语和隐私说明。
// 文字照抄 design/copy.md「子页面 · 预约沟通」，不要改写。
// 页面（src/pages/contact.astro）、提交脚本（src/contact/）和接口的字段表
// （src/worker/contact/schema.ts）都从这里读。

/** 设计稿 screens/page-contact.html 的 <title> */
export const CONTACT_TITLE = 'ClinkAI 预约沟通';

/** 大标题分两行，句号是标题后面的实心圆点 */
export const CONTACT_HEADING = ['LET’S', 'TALK'] as const;

export const CONTACT_INTRO =
  '告诉我们你的品牌和想去的市场，我们会带着初步想法来聊。';

/** 表单每一项的标签。键名是设计稿里控件的 name，也是接口的字段名 */
export const FIELD_LABELS = {
  brand: '品牌名',
  site: '官网或店铺链接',
  market: '想去的市场',
  service: '需要哪些服务',
  budget: '月预算',
  contact: '怎么联系你',
  note: '补充说明（选填）',
} as const;

export const MARKETS = [
  '北美',
  '欧洲',
  '中东',
  '东南亚',
  '日韩',
  '拉美',
  '其他',
] as const;

export const SERVICES = [
  '策略',
  '品牌',
  '广告',
  '达人',
  '内容',
  '结果分析',
] as const;

/** 「怎么联系你」输入框里的占位文字 */
export const CONTACT_PLACEHOLDER = '微信 / 邮箱 / 电话';

export const SUBMIT_LABEL = '提交，预约沟通 →';

/** 月预算下拉里排在各档后面的那一项 */
export const BUDGET_FALLBACK = '先聊聊再说';

/** 左下角联系方式两行的标签 */
export const DETAIL_LABELS = { email: '邮箱', wechat: '微信' } as const;

// ---------- 【待填】 ----------
// design/copy.md 末尾的清单：这三项要用户给真实信息。
// 没补齐（null）的那一块页面上整块隐藏，不留占位字样；补齐时只改这里。
export interface ContactTodo {
  /** 联系邮箱：公开显示在页面上的那个，和接口的收件地址（CONTACT_TO，放 secret）不是一回事 */
  readonly email: string | null;
  /** 微信号 */
  readonly wechat: string | null;
  /** 月预算的分档，按从低到高排。没补齐时月预算整块隐藏，接口也不收 budget */
  readonly budgetTiers: readonly string[] | null;
}

export const CONTACT_TODO: ContactTodo = {
  email: null,
  wechat: null,
  budgetTiers: null,
};

// ---------- 提交时的提示语和隐私说明 ----------
// 照抄 design/copy.md「子页面 · 预约沟通」的「提交表单时的提示语」一节（2026-11-29 补），不要改写。
// 放在哪、长什么样见同一处的「表单的规则」：都在提交按钮下面，先提示语、后隐私说明；
// 提示语一次只显示一句，隐私说明一直显示。

/** 提交结果的提示语有哪几句。显示的那一句的键名写在提示语那一行的 data-message 上 */
export type StatusMessage =
  'success' | 'invalid' | 'rateLimited' | 'failed' | 'duplicate';

export interface ContactCopy {
  /**
   * 隐私说明，一句话，拆成三段：中间那段是指到隐私说明页的链接（copy.md：句子最后的「隐私说明」四个字）。
   * 这句话必须和实际做法一致：表单内容只发邮件、不存库。做法变了，先改这句和隐私说明页。
   */
  readonly privacy: {
    readonly before: string;
    readonly link: string;
    readonly after: string;
  };
  /** 提交成功 */
  readonly success: string;
  /** 有字段没通过时的整体提示（每个字段自己的提示在 fieldErrors） */
  readonly invalid: string;
  /** 提交太频繁：一分钟内提交太多次（接口回 429） */
  readonly rateLimited: string;
  /** 没发出去：发信失败、服务端出错、网络不通、超时 */
  readonly failed: string;
  /** 已经提交成功以后又点了一次 */
  readonly duplicate: string;
  /** 出错字段下面的那行小字，按错误码：必填没填（多选一个都没选也算）、太长、格式不对 */
  readonly fieldErrors: {
    readonly required: string;
    readonly too_long: string;
    readonly invalid: string;
  };
}

export const CONTACT_COPY: ContactCopy = {
  privacy: {
    before: '提交的内容只会发到我们的邮箱，用来回复你和准备这次沟通。详见',
    link: '隐私说明',
    after: '。',
  },
  success: '收到了。我们会按你留的联系方式回复你。',
  invalid: '有几项还没填好，已经标出来了。',
  rateLimited: '提交得太频繁了，请过一分钟再试。',
  failed: '没有发送成功，请稍后再试一次。',
  duplicate: '已经收到了，不用再提交。',
  fieldErrors: {
    required: '这一项不能空着。',
    too_long: '太长了，请写短一点。',
    invalid: '格式不对，请检查一下。',
  },
};

/** 月预算下拉的全部选项：各档加「先聊聊再说」。分档没补齐时是 null */
export function budgetOptions(
  tiers: readonly string[] | null,
): readonly string[] | null {
  return tiers && tiers.length > 0 ? [...tiers, BUDGET_FALLBACK] : null;
}

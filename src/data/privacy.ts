// 隐私说明页（src/pages/privacy.astro）的文字。
//
// 标题、页面标题和描述照抄 design/copy.md「隐私说明页」。正文以这一份为准：
// 设计侧 2026-11-29 逐句看过，没有改动，copy.md 里不再抄一遍。这一页是对外的说明，上线前用户要自己读一遍。
//
// 正文只写代码里查得到的事实，每一句对应的出处：
// - 表单收哪几项：接口的字段表（src/worker/contact/schema.ts），页面上的这一串是从字段表生成的；
// - 发到收件邮箱、不存库、日志不记内容和 IP：src/worker/contact/handler.ts 和它的测试；
// - 按 IP 限流：wrangler.jsonc 的 CONTACT_RATE_LIMITER，说明在 docs/contact-api.md；
// - 访问记录记哪几项：记数接口的约定（src/worker/visit/schema.ts 的 VISIT_FIELDS），页面上的这一串是从它生成的；
//   不记 IP、不用 cookie、不给访客编号：src/worker/visit/handler.ts、src/visit/report.ts 和它们的测试；
//   保留三个月：Workers Analytics Engine 的官方说明，链接在 docs/analytics.md；
// - 没有 cookie、没有第三方脚本：tests/privacy-page.test.ts 和 tests/no-online-assets.test.ts 盯着。
// 站点的做法变了（比如访问记录多记一项），先改这里，测试会提醒。

import { VISIT_FIELDS, type VisitField } from '../worker/visit/schema';

/** 这一页的地址。入口是预约沟通表单下面那句隐私说明里的链接（design/copy.md「隐私说明页」） */
export const PRIVACY_HREF = '/privacy/';

/** 页面标题 */
export const PRIVACY_TITLE = 'ClinkAI 隐私说明';

/** 这一页的描述，显示在搜索结果和分享卡片上 */
export const PRIVACY_DESCRIPTION =
  '这个网站收集哪些信息、用来做什么、不做什么。';

/**
 * 英文大标题，一项一行。
 * design/copy.md 要的是 PRIVACY 后面跟一个平面的句号（图形，不是字符）。但标题是 190px，
 * 「PRIVACY」加 110px 的圆点约 810px 宽，放不进 720px 的左栏，会压到右栏的正文上。
 * 怎么排等设计侧定（Issue #41），这之前先保留字符「.」，页面上也不画圆点（privacy.astro 的 period={false}）。
 */
export const PRIVACY_HEADING = ['PRIVACY.'] as const;

/** 标题下面的那段话 */
export const PRIVACY_LEAD =
  '这个网站收集两样东西：你在预约沟通表单里填写的内容，和认不出是谁的访问记录。下面写明收什么、用来做什么、不做什么。';

export const PRIVACY_UPDATED_LABEL = '最后更新';

/** 这份说明最后一次改动的日期。改了上面或下面的任何一句，把它也改了 */
export const PRIVACY_UPDATED = '2026-11-28';

/**
 * 访问记录里每一项在页面上怎么说。记数接口多记一项，这里不补上类型检查就过不了。
 */
export const VISIT_FIELD_LABELS: Record<VisitField, string> = {
  path: '打开的是哪个页面',
  referrer: '从哪个网站点过来的（只记域名，不记完整地址）',
  country: '所在的国家或地区',
  device: '用的是手机还是电脑',
};

export interface PrivacySection {
  /** 小节的锚点 */
  readonly id: string;
  readonly title: string;
  /** 这一节的内容，按顺序：字符串是一段话，数组是一个列表 */
  readonly blocks: readonly (string | readonly string[])[];
  /** 这一节末尾带一个去预约沟通页的链接 */
  readonly contactLink?: boolean;
}

export interface PrivacyFacts {
  /** 表单现在收的每一项在页面上的标签，按表单的顺序 */
  readonly fieldLabels: readonly string[];
  /** 公开的联系邮箱（【待填】，src/data/contact.ts）。没补齐时不提邮箱 */
  readonly email: string | null;
}

export function privacySections({
  fieldLabels,
  email,
}: PrivacyFacts): readonly PrivacySection[] {
  return [
    {
      id: 'form',
      title: '你提交的表单',
      blocks: [
        '在预约沟通页提交表单时，我们会收到你填写的这几项：',
        fieldLabels,
        '这些内容会作为一封邮件发到我们自己的收件邮箱，用来回复你、准备这次沟通。',
        '网站不把表单内容存进数据库，我们的日志里也不记录表单内容和你的联系方式。',
      ],
    },
    {
      id: 'rate-limit',
      title: '防止重复提交',
      blocks: [
        '为了挡住短时间内的连续提交，表单接口会按 IP 地址限制提交次数。IP 地址只用来计数，不写进日志，也不会和表单内容一起发给我们。',
      ],
    },
    {
      id: 'visits',
      title: '访问记录',
      blocks: [
        '每次打开页面，网站会记一条访问记录，只有这几项：',
        VISIT_FIELDS.map((field) => VISIT_FIELD_LABELS[field]),
        '用来了解哪些页面有人看、访客从哪里来。',
        '访问记录里没有 IP 地址，不用 cookie，也不给访客编号，所以从这些记录里认不出是谁。国家或地区是托管方按 IP 地址判断出来的，手机还是电脑是从浏览器信息里粗分的；IP 地址和浏览器信息本身都不进记录。',
        '记录由网站自己的代码写进 Cloudflare 的统计服务，保留三个月。',
      ],
    },
    {
      id: 'hosting',
      title: '访问网站本身',
      blocks: [
        '网站托管在 Cloudflare。和访问任何网站一样，浏览器连到服务器时，托管方会处理 IP 地址、浏览器类型这类传输页面必需的技术信息。',
      ],
    },
    {
      id: 'never',
      title: '我们不做的事',
      blocks: [
        [
          '不使用 cookie。',
          '不加载第三方的统计、广告或社交媒体脚本。',
          '不做跨网站追踪，不做设备指纹。',
        ],
      ],
    },
    {
      id: 'requests',
      title: '查看、更正或删除',
      blocks: [
        email
          ? `想查看、更正或删除你提交过的内容，可以在预约沟通页留言，或者发邮件到 ${email}。`
          : '想查看、更正或删除你提交过的内容，可以在预约沟通页留言告诉我们。',
      ],
      contactLink: true,
    },
  ];
}

// 「增长服务」页（W-05，#83）的文字。照抄 design/copy.md「子页面 · 增长服务」，不要改写。
// 这一页讲的是我们替品牌做海外市场，但页面上不写「代运营」这个词（用户定）；也不写汇报多久一次、
// 费用、合作期限、每层交付什么，这些要详细沟通才知道（design/copy.md 这一节末尾）。

/** 页面标题，和设计稿 screens/page-services.html 的 <title> 一样 */
export const SERVICES_TITLE = 'ClinkAI 增长服务';

/** 页面的描述（搜索结果和分享卡片上）。copy.md 里单独列了一行，和大标题下面那一句是同一句话 */
export const SERVICES_DESCRIPTION =
  '做你的海外市场部：你管产品和预算，其余的交给我们。';

/** 英文大标题的两行。第二行后面跟一个平面的句号，是图形不是字符（在组件里画） */
export const SERVICES_HEADING = ['WE RUN IT', 'FOR YOU'] as const;

/**
 * 手机上的大标题，一项一行（design/screens-mobile/page-services.html：88px 一行放不下，拆三行）。
 * 字和上面两行一样，只是拆法不同；最后一行后面同样跟一个平面的句号
 */
export const SERVICES_PHONE_HEADING = ['WE RUN', 'IT FOR', 'YOU'] as const;

/** 大标题下面的那一句 */
export const SERVICES_INTRO =
  '做你的海外市场部：你管产品和预算，其余的交给我们。';

export interface ServicesRow {
  readonly no: string;
  /** 英文大字 */
  readonly name: string;
  /** 大字后面的中文 */
  readonly label: string;
  /** 右边的说明 */
  readonly text: string;
}

/** 两行分工：你做什么、我们做什么。「六层」指首页首屏那六层，这一页不再列出来 */
export const SERVICES_ROWS: readonly ServicesRow[] = [
  {
    no: '01',
    name: 'YOU',
    label: '你',
    text: '给产品和样品、定预算、给账号权限、审内容、拍板。',
  },
  {
    no: '02',
    name: 'US',
    label: '我们',
    text: '六层都自己做：可以全交给我们，也可以只挑几层。',
  },
];

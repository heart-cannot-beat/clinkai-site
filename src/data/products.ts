// 「我们的产品」页（P-03）里页面和第 1 屏都要用的文字。照抄 design/copy.md，不要改写。

/** 设计稿 screens/page-products.html 的 <title> */
export const PRODUCTS_TITLE = 'ClinkAI 我们的产品';

/**
 * 手机上第 1 屏的大标题，一项一行（design/screens-mobile/page-products.html：88px 一行放不下，拆三行）。
 * 字和桌面的 OUR OWN TOOLS 一样，只是拆法不同
 */
export const PRODUCTS_PHONE_HEADING = ['OUR', 'OWN', 'TOOLS'] as const;

/** 第 1 屏大标题下面的那一句；也是这一页的描述 */
export const PRODUCTS_INTRO = '我们团队每天跑项目用的两个工具。';

// ---------- 第 2、3 屏（#56）：照抄 design/copy.md「第 2 屏 · ClinkAI Ads」「第 3 屏 · ClinkAI Creators」 ----------

/** 两屏共用的暂停按钮的无障碍名称：按下前、按下后 */
export const PRODUCTS_PAUSE_LABEL = '暂停这一屏的动画';
export const PRODUCTS_RESUME_LABEL = '继续播放';

/** 第 2 屏：两个只在键盘聚焦时才显示的按钮，各转一格 */
export const ADS_PREVIOUS_LABEL = '上一个产品';
export const ADS_NEXT_LABEL = '下一个产品';

/** 第 2 屏整圈的无障碍说明：动效版、静态帧 */
export const ADS_RING_LIVE_LABEL =
  '示例：七个不同产品的广告站成一圈，慢慢转。每个产品是一叠版本，最前面带「胜出」标记的那张是这一轮测出来赢的；转到中间的最近、最大';
export const ADS_RING_STILL_LABEL =
  '示例：七个不同产品的广告站成一圈。每个产品是一叠版本，最前面带「胜出」标记的那张是这一轮测出来赢的；中间的最近、最大，越往两边越远、越小越暗';

/**
 * 手机上那一圈的无障碍说明（design/copy.md「手机版和桌面不一样的字」）：手机上只看得见三叠，
 * 两边的只露出一半，可以左右滑。静态帧和动效版都用这一句
 */
export const ADS_RING_PHONE_LABEL =
  '示例：七个不同产品的广告站成一圈。每个产品是一叠版本，最前面带「胜出」标记的那张是这一轮测出来赢的；中间的最近、最大，两边的只露出一半，左右滑可以换到中间';

/** 第 3 屏整屏卡片的无障碍说明：动效版、静态帧（12-02 起说到两个画面，#78） */
export const CREATORS_DECK_LIVE_LABEL =
  '示例：几条达人画面大小不一、互相压着。每隔几秒每位达人往前走一步：找达人、发邀约、跟进确认、收作品，走得越远的卡片越大越亮。还在谈的时候卡片里是达人平时发的内容，走到收作品时换成带货作品；收到作品的那位离开，新的一位从最左边进来';
export const CREATORS_DECK_STILL_LABEL =
  '示例：四条达人画面大小不一、互相压着。合作走得越远的越大越亮：右边最大的那条是已经收到的带货作品；左边三条还在谈，放的是达人平时发的内容，最小最灰的那条刚找到';

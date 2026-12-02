// 首屏（01 首屏 · 一摞）只有动效版才有的字，照抄 design/copy.md「只有动效版才有的字」（#62）。
// 静态帧（src/home/HeroScreen.astro）里没有这些；动效挂上去以后由 src/home/hero-live.ts 摆到板上。

/** 图例里当前那一行底下的说明，按层的顺序（0 是 01 策略） */
export const HERO_LAYER_NOTES = [
  '先看清市场和人群，再定目标和预算。',
  '解决品牌到了海外叫什么、长什么样、怎么说话。',
  '一个创意做多个版本，测完只投胜出的那版。',
  '找达人、发邀约、跟进度、收作品，我们负责。',
  '社媒、短视频、详情页。',
  '每一轮测出了什么，都带进下一轮。',
] as const;

/** 01 策略那块板上依次冒出来的五个标签 */
export const HERO_STRATEGY_TAGS = [
  '定位',
  '人群',
  '渠道',
  '节奏',
  '市场',
] as const;

/**
 * 02 品牌那块板每 2 秒换一个（虚构品牌）：名字和板的底色。
 * 第一个就是静态帧里的那块（HALFMILE，橙色）。颜色是示例品牌自己的，只用在这块板上，不进设计规范变量。
 */
export const HERO_BRANDS = [
  { name: 'HALFMILE', color: '#E8542F' },
  { name: 'FERNWELL', color: '#7FA58B' },
  { name: 'NIBBL', color: '#8E9C7A' },
  { name: 'DAWNROAST', color: '#C9653E' },
  { name: 'PEBBLESOUND', color: '#2346C8' },
  { name: 'FIELDCELL', color: '#5F6B3F' },
  { name: 'NOOKBOT', color: '#2A2A28' },
  { name: 'ACME CHARGE', color: '#F26A1B' },
] as const;

/** 04 达人那块板轮流出现的四位达人（账号名是设计侧编的）。第一位的画面就是静态帧里那张 */
export const HERO_CREATORS = [
  {
    handle: '@slowpour.sunday',
    frame: 'ugc_dawn.jpg',
    avatar: 'avatar_dawn.jpg',
  },
  {
    handle: '@noor.on.the.go',
    frame: 'ugc_pebble.jpg',
    avatar: 'avatar_pebble.jpg',
  },
  {
    handle: '@kenji.runs',
    frame: 'ugc2_halfmile.jpg',
    avatar: 'avatar_halfmile.jpg',
  },
  {
    handle: '@chargedmiles.co',
    frame: 'ugc_acme.jpg',
    avatar: 'avatar_acme.jpg',
  },
] as const;

/** 03 广告那块板轮流出现的图。第一张就是静态帧里那张 */
export const HERO_AD_IMAGES = [
  'acme_moon.jpg',
  'pebble_trumpet.jpg',
  'halfmile_dandelion.jpg',
  'dawn_alarm.jpg',
] as const;

/** 05 内容那块板四宫格里的图。第一张就是静态帧里铺满整块板的那张 */
export const HERO_CONTENT_IMAGES = [
  'dew_dots.jpg',
  'nibbl_tv.jpg',
  'field_deer.jpg',
  'dawn_sun.jpg',
] as const;

/**
 * 左下角暂停键的名称（#70）：在播时、停住时各一句。板上的内容一直在动，要能停。
 * 和产品页第 2、3 屏、首页第 4 屏是同一对字。
 */
export const HERO_PAUSE_LABEL = '暂停这一屏的动画';
export const HERO_RESUME_LABEL = '继续播放';

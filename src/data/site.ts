// 页头上的导航。文字照抄 design/copy.md「所有页面共用」，不要改写。
//
// 三项都是真实地址：「增长服务」（W-05，#83，src/pages/services.astro）、
// 「我们的产品」「关于我们」（P-03，src/pages/products.astro、about.astro），
// 「预约沟通」也是（P-04，src/pages/contact.astro）。页头组件和首页结尾屏的按钮都从这里读。
// 「增长服务」原来跳回首页首屏（#services，用户 2026-11-29 定的，Issue #12），只有六个词，太单薄；
// 2026-12-02 下午起有了自己的页面（用户定）。首屏就在首页最上面，以前复制走的 /#services 落到的地方和 / 一样，
// 所以首页上的 #services 锚点拿掉了。
// 「作品」原来在「增长服务」后面、指到第 2 屏版本墙，2026-12-02 拿掉了（用户定：现在还没有真实案例，
// W-04，Issue #81）。等有了真实案例、做了单独的页面再加回来。

export type NavKey = 'services' | 'products' | 'about';

export interface NavItem {
  readonly key: NavKey;
  readonly label: string;
  readonly href: string;
}

export const HOME_HREF = '/';

/**
 * 首页里的锚点，标在第 2 屏上（src/pages/index.astro）。名字照设计稿里导航原来的写法。
 * work 是原来「作品」的落点，页头拿掉「作品」以后没有链接指过来了；留着，以前复制走的 /#work 还能落到版本墙。
 * 原来首屏上还有一个 services（「增长服务」的落点），W-05 拿掉了，见文件开头
 */
export const HOME_ANCHORS = { work: 'work' } as const;

/** 标志的无障碍名称（设计稿 screens/*.html 里的 aria-label） */
export const LOGO_LABEL = 'ClinkAI 首页';
export const LOGO_TEXT = 'CLINKAI';

export const NAV_ITEMS: readonly NavItem[] = [
  { key: 'services', label: '增长服务 ↗', href: '/services/' },
  { key: 'products', label: '我们的产品 ↗', href: '/products/' },
  { key: 'about', label: '关于我们 ↗', href: '/about/' },
];

/** 「预约沟通 →」按钮。箭头单独放，读屏时不念 */
export const CONTACT_CTA = { label: '预约沟通', arrow: '→', href: '/contact/' };

/** 菜单按钮的无障碍名称（design/copy.md） */
export const MENU_LABEL = '打开菜单';

/** 右下角的滚动提示（design/copy.md） */
export const SCROLL_HINT = 'SCROLL ↓';

/**
 * 左下角声音开关的无障碍名称（M-02）。开没开由按钮的按下状态（aria-pressed）表达，名字不变。
 * design/copy.md 没有列这一项，用的是首屏小样（design/motion/hero-prototype/）里按钮上的字，已在 #32 里问设计侧。
 * 开关只在动效模式下出现，静态帧里没有（和设计稿一样）。
 */
export const SOUND_TOGGLE_LABEL = '开启声音';

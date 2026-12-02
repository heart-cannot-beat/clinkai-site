// 手机的截图对比（P-02）比哪些屏、差多少算失败。说明见 docs/visual-compare.md「手机」。
// 基准图从 design/screens-mobile/*.html 用自托管字体现渲染（refs-mobile/ 是近似图，不能拿来比）。
import type { Exception } from './screens';

/** 手机稿是 390 宽画的；一屏 844 高 */
export const PHONE_VIEWPORT = { width: 390, height: 844 };

/** 要比的一帧 */
export interface PhoneScreen {
  /** design/screens-mobile/ 里的文件名（不带 .html） */
  name: string;
  /** 站点上的地址 */
  path: string;
  /** 这一屏在站点页面上的选择器 */
  selector: string;
  /**
   * 比一屏长、内容正常往下排的页（关于我们、预约沟通，README「手机上的通用规则」第 6 条）：
   * 整页比。视口拉到站点这一页那么高，设计稿那一帧也拉到同样高（下面只有底色和角落的两个部件）
   */
  flow?: boolean;
  /** 截站点之前先打开展开的菜单（menu.html） */
  openMenu?: boolean;
  /** 带图片比时，差异像素占整屏的比例上限 */
  maxRatioWithImages: number;
  /**
   * 渲染基准图时去掉的东西（display: none，后面的内容跟着往上排）：设计稿里【待填】的占位，
   * 站点在真实信息补齐之前不渲染。补齐、站点开始显示那一块时，对比会失败：那时把这一项删掉
   */
  removedInDesign?: Exception[];
  /** 第一遍（藏起图片）的像素上限，不写就用 LAYOUT.maxPixels（同桌面） */
  maxLayoutPixels?: number;
}

/** 站点上一屏的外层（Screen.astro） */
const screen = (name: string) => `[data-screen="${name}"]`;

const percent = (value: number): number => value / 100;

export const PHONE_SCREENS: PhoneScreen[] = [
  // 我们的产品：一页三屏
  {
    name: 'page-products',
    path: '/products/',
    selector: screen('page-products'),
    maxRatioWithImages: percent(0.002), // 没有图片
  },

  // 增长服务：一屏，只有字
  {
    name: 'page-services',
    path: '/services/',
    selector: screen('page-services'),
    maxRatioWithImages: percent(0.002), // 没有图片
  },

  // 关于我们：比一屏长
  {
    name: 'page-about',
    path: '/about/',
    selector: screen('page-about'),
    flow: true,
    maxRatioWithImages: percent(0.002), // 没有图片
    removedInDesign: [
      {
        selector: 'dl',
        reason:
          '底部四项事实（成立、团队、办公地、投放平台）都是【待填】，补齐之前站点整块不显示（src/data/about.ts）',
      },
    ],
  },

  // 预约沟通：比一屏长，表单单列
  {
    name: 'page-contact',
    path: '/contact/',
    selector: '.contact-page',
    flow: true,
    maxRatioWithImages: percent(0.002), // 没有图片
    removedInDesign: [
      {
        selector: 'label:has(select[name="budget"])',
        reason:
          '月预算的分档是【待填】，补齐之前站点不显示月预算（src/data/contact.ts）',
      },
      {
        selector: 'dl',
        reason:
          '表单后面的邮箱、微信都是【待填】，补齐之前站点不显示（src/data/contact.ts）',
      },
    ],
  },

  // 展开的菜单（D-12）：在「我们的产品」页打开，和稿子画的一样
  {
    name: 'menu',
    path: '/products/',
    // 整屏的那一层（固定在窗口上，390×844），圆点和关闭按钮叠在它上面一起截进来
    selector: '[data-menu-sheet]',
    openMenu: true,
    maxRatioWithImages: percent(0.002), // 没有图片
    removedInDesign: [
      {
        selector: 'dl',
        reason:
          '邮箱、微信都是【待填】，没补齐之前那两行不显示（design/copy.md「展开的菜单」）',
      },
    ],
  },
];

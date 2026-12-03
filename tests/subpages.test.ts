import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';
import { beforeAll, describe, expect, it } from 'vitest';
import manifest from '../design/assets/manifest.json';
import designCopy from '../design/copy.md?raw';
import designMotion from '../design/motion.md?raw';
import AboutFacts from '../src/about/AboutFacts.astro';
import AboutScreen from '../src/about/AboutScreen.astro';
import { ABOUT_FACT_LABELS, ABOUT_FACTS } from '../src/data/about';
import {
  ADS_RING_STILL_LABEL,
  CREATORS_DECK_STILL_LABEL,
} from '../src/data/products';
import {
  SERVICES_DESCRIPTION,
  SERVICES_HEADING,
  SERVICES_INTRO,
  SERVICES_ROWS,
  SERVICES_TITLE,
} from '../src/data/services';
import { CONTACT_CTA, NAV_ITEMS } from '../src/data/site';
import { exampleImageFiles } from '../src/media/catalog';
import { preparePicture } from '../src/media/picture';
import AboutPage from '../src/pages/about.astro';
import ProductsPage from '../src/pages/products.astro';
import ServicesPage from '../src/pages/services.astro';
import ProductsAdsScreen from '../src/products/ProductsAdsScreen.astro';
import ProductsCreatorsScreen from '../src/products/ProductsCreatorsScreen.astro';
import ProductsIntroScreen from '../src/products/ProductsIntroScreen.astro';
import { RING_PLACES } from '../src/products/ads-ring';
import { desktopView, phoneView, withoutPhoneCorners } from './phone-helpers';
import {
  DECK_CREATORS,
  DECK_PLACES,
  DECK_START,
} from '../src/products/creators-deck';
import ServicesScreen from '../src/services/ServicesScreen.astro';

// 子页面「我们的产品」「关于我们」的静态版（P-03），和 12-02 加的「增长服务」（W-05，#83）：
// 每一屏就是 design/screens/ 里对应文件的那一帧。
// 这里把站点渲染出来的每一屏和设计稿的 HTML 源对照：文字、无障碍说明、用到的图片，
// 以及广告那一圈和达人卡片里每个东西的位置、大小、明暗。
// 字号、颜色这些样式上的对照靠截图（PR 里附图；进 CI 的截图对比是 P-07）。

const designScreens = import.meta.glob<string>(
  '../design/screens/page-*.html',
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

const SCREENS = [
  { name: 'page-products', component: ProductsIntroScreen },
  { name: 'page-products-ads', component: ProductsAdsScreen },
  { name: 'page-products-creators', component: ProductsCreatorsScreen },
  { name: 'page-about', component: AboutScreen },
  { name: 'page-services', component: ServicesScreen },
] as const;

type ScreenName = (typeof SCREENS)[number]['name'];
const NAMES = SCREENS.map((screen) => screen.name);
const PRODUCT_SCREENS = NAMES.slice(0, 3);

/** 设计稿某一屏 <body> 里的内容 */
function designFrame(name: ScreenName): string {
  const html = designScreens[`../design/screens/${name}.html`];
  if (!html) throw new Error(`设计稿里没有 ${name}.html`);
  return html.slice(html.indexOf('<body>') + '<body>'.length);
}

// 关于我们底部四项事实是【待填】：没补齐之前站点上整块不渲染，对照时先把设计稿里的这一块拿掉
const FACTS_BLOCK = /<dl\b[\s\S]*?<\/dl>/;

/** 设计稿里站点现在应该渲染出来的部分 */
function expectedFrame(name: ScreenName): string {
  const frame = designFrame(name);
  return name === 'page-about' ? frame.replace(FACTS_BLOCK, '') : frame;
}

function decode(value: string): string {
  return value
    .replaceAll('&quot;', '"')
    .replaceAll('&#34;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}

/** 读得到的文字，按出现的顺序，一段一项 */
function textRuns(html: string): string[] {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '')
    .split(/<[^>]+>/)
    .map((run) => decode(run).replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** 无障碍说明：aria-label 和不为空的 alt，按出现的顺序 */
function descriptions(html: string): string[] {
  return [...html.matchAll(/\s(?:aria-label|alt)="([^"]+)"/g)].map((match) =>
    decode(match[1]!),
  );
}

// 站点上的图走图片管线（src/media/），地址不再是原来的文件名：用管线把地址反查回文件名
const fileBySrc = new Map<string, string>();

/** <img> 用到的文件名，按出现的顺序 */
function imageFiles(html: string): string[] {
  return [...html.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g)].map((match) => {
    const src = decode(match[1]!);
    return fileBySrc.get(src) ?? src.split('/').pop()!.split('?')[0]!;
  });
}

/** 页面上的每张图：<img> 标签，和包着它的 <picture>（没有就是空的） */
function images(html: string): { img: string; picture: string }[] {
  const found: { img: string; picture: string }[] = [];
  const rest = html.replace(
    /<picture\b[^>]*>[\s\S]*?<\/picture>/g,
    (picture) => {
      found.push({ img: /<img\b[^>]*>/.exec(picture)?.[0] ?? '', picture });
      return '';
    },
  );
  for (const match of rest.matchAll(/<img\b[^>]*>/g)) {
    found.push({ img: match[0], picture: '' });
  }
  return found;
}

/** 标签上某个属性的值 */
const attribute = (tag: string, name: string): string | undefined => {
  const value = new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
  return value === undefined ? undefined : decode(value);
};

/** 内联样式里某一项的值，例如 style(tag, 'left') → '39px' */
const style = (tag: string, property: string): string | undefined =>
  new RegExp(`(?:^|;\\s*)${property}:\\s*([^;]+)`).exec(
    attribute(tag, 'style') ?? '',
  )?.[1];

/** 内联样式里一个像素值 */
const px = (tag: string, property: string): number | undefined => {
  const value = style(tag, property);
  return value === undefined ? undefined : Number(value.replace('px', ''));
};

const numbers = (value: string): number[] =>
  (value.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

let container: AstroContainer;
const rendered = new Map<ScreenName, string>();
let productsPage = '';
let aboutPage = '';
let servicesPage = '';

beforeAll(async () => {
  for (const file of exampleImageFiles) {
    fileBySrc.set((await preparePicture(file)).src, file);
  }
  container = await AstroContainer.create();
  for (const screen of SCREENS) {
    rendered.set(screen.name, await container.renderToString(screen.component));
  }
  productsPage = await container.renderToString(ProductsPage);
  aboutPage = await container.renderToString(AboutPage);
  servicesPage = await container.renderToString(ServicesPage);
});

const site = (name: ScreenName) => rendered.get(name)!;

/**
 * 静态帧里画出来的部分：<template> 里的东西不渲染、不下载（第 3 屏等着进场的四位，
 * 和每张卡片里没露着的另一个画面，#78）。<template> 套着 <template>，所以用 DOM 拿掉，不用正则
 */
function stillFrame(html: string): string {
  const document = new Window().document;
  document.body.innerHTML = html;
  for (const template of document.querySelectorAll('template')) {
    template.remove();
  }
  // 只在手机上显示的那一份（P-02）另外和 design/screens-mobile/ 比，见文末「手机」
  for (const phone of document.querySelectorAll('[data-phone="only"]')) {
    phone.remove();
  }
  return document.body.innerHTML;
}

/** 某个 <template data-…> 里的 HTML（第一个） */
function templateContent(html: string, attribute: string): string {
  const document = new Window().document;
  document.body.innerHTML = html;
  return document.querySelector(`template[${attribute}]`)?.innerHTML ?? '';
}

/** 视频的 <source> 用到的文件名，按出现的顺序 */
function videoFiles(html: string): string[] {
  return [...html.matchAll(/<source\b[^>]*?\ssrc="([^"]+)"/g)].map(
    (match) => decode(match[1]!).split('/').pop()!.split('?')[0]!,
  );
}

describe('子页面：每一屏照抄设计稿', () => {
  it('交接包里有这 5 个文件（防止读错路径导致空比空）', () => {
    for (const name of NAMES) {
      expect(textRuns(designFrame(name)).length, name).toBeGreaterThan(10);
    }
  });

  it.each(NAMES)('%s：读得到的文字一字不差，顺序也一样', (name) => {
    expect(textRuns(stillFrame(site(name)))).toEqual(
      textRuns(expectedFrame(name)),
    );
  });

  it.each(NAMES)('%s：无障碍说明和设计稿一致', (name) => {
    expect(descriptions(stillFrame(site(name)))).toEqual(
      descriptions(expectedFrame(name)),
    );
  });

  it.each(NAMES)('%s：用到的图片与设计稿一致，顺序也一样', (name) => {
    expect(imageFiles(stillFrame(site(name)))).toEqual(
      imageFiles(expectedFrame(name)),
    );
  });

  it('图片的地址是站点自己的，不指向交接包', () => {
    for (const page of [productsPage, aboutPage, servicesPage]) {
      expect(page).not.toContain('../assets/');
      expect(page).not.toContain('design/');
    }
  });
});

describe('我们的产品：一页三屏', () => {
  it('页面标题照设计稿，三屏按顺序排', () => {
    const order = [...productsPage.matchAll(/data-screen="([^"]+)"/g)].map(
      (match) => match[1],
    );

    expect(productsPage).toContain('<html lang="zh-CN">');
    expect(productsPage).toContain('<title>ClinkAI 我们的产品</title>');
    expect(order).toEqual(PRODUCT_SCREENS);
  });

  it('页面的描述是第 1 屏大标题下面的那一句', () => {
    expect(productsPage).toMatch(
      /<meta[^>]*name="description"[^>]*content="我们团队每天跑项目用的两个工具。"/,
    );
  });

  it('只有一个一级标题，在第 1 屏；英文大标题标成英文，句号是装饰', () => {
    const heading =
      /<h1[^>]*lang="en"[\s\S]*?<\/h1>/.exec(
        desktopView(site('page-products')),
      )?.[0] ?? '';

    // 桌面、手机各一个，另一个藏着（P-02）
    expect(desktopView(productsPage).match(/<h1\b/g)).toHaveLength(1);
    expect(phoneView(productsPage).match(/<h1\b/g)).toHaveLength(1);
    expect(textRuns(heading)).toEqual(['OUR OWN', 'TOOLS']);
    expect(heading).toMatch(
      /<span[^>]*class="period[^"]*"[^>]*aria-hidden="true"/,
    );
  });

  it('第 1 屏的两行产品名跳到本页的第 2 屏和第 3 屏', () => {
    const links = [
      ...desktopView(site('page-products')).matchAll(
        /<h2\b[^>]*>\s*<a\b[^>]*href="([^"]+)"[^>]*>\s*([^<]+?)\s*<\/a>/g,
      ),
    ].map((match) => [match[1], match[2]]);

    expect(links).toEqual([
      ['#ads', 'ClinkAI Ads'],
      ['#creators', 'ClinkAI Creators'],
    ]);

    // 锚点正好在对应那一屏的前面
    const position = (needle: string) => productsPage.indexOf(needle);
    expect(position('id="ads"')).toBeGreaterThan(
      position('data-screen="page-products"'),
    );
    expect(position('id="ads"')).toBeLessThan(
      position('data-screen="page-products-ads"'),
    );
    expect(position('id="creators"')).toBeGreaterThan(
      position('data-screen="page-products-ads"'),
    );
    expect(position('id="creators"')).toBeLessThan(
      position('data-screen="page-products-creators"'),
    );
    expect(productsPage.match(/\sid="(?:ads|creators)"/g)).toHaveLength(2);
  });

  it('只有第 1 屏的页头是真页头，下面两屏的对读屏软件隐藏、不进 Tab 顺序；都标着「我们的产品」', () => {
    const headers = productsPage.match(/<header\b[^>]*>/g) ?? [];

    expect(headers).toHaveLength(3);
    expect(
      headers.filter((tag) => tag.includes('aria-hidden="true"')),
    ).toHaveLength(2);
    expect(site('page-products')).not.toMatch(/<header\b[^>]*aria-hidden/);

    for (const name of PRODUCT_SCREENS) {
      const header = /<header\b[\s\S]*?<\/header>/.exec(site(name))?.[0] ?? '';
      const links = header.match(/<a\b[^>]*>/g) ?? [];

      expect(header.match(/aria-current="page"/g), name).toHaveLength(1);
      expect(header, name).toMatch(/aria-current="page"[^>]*>\s*我们的产品 ↗/);
      // 标志、三个导航项、「预约沟通」
      expect(links, name).toHaveLength(5);
      for (const link of links) {
        expect(link.includes('tabindex="-1"'), name).toBe(
          name !== 'page-products',
        );
      }
    }
  });

  it('深色的两屏用纸色的页头和角落部件', () => {
    for (const name of [
      'page-products-ads',
      'page-products-creators',
    ] as const) {
      expect(site(name), name).toMatch(/class="[^"]*\bbg-ink\b/);
      expect(site(name), name).toMatch(/class="[^"]*\bplain\b[^"]*\bpaper\b/);
      expect(site(name), name).toMatch(/class="sound-dot paper/);
    }
  });

  it('角落部件照设计稿：SCROLL 只在第 1 屏，菜单按钮每屏一个、只有第 1 屏的进 Tab 顺序', () => {
    const buttons =
      withoutPhoneCorners(productsPage).match(/<button\b[^>]*>/g) ?? [];

    expect(buttons).toHaveLength(3);
    expect(buttons.filter((tag) => tag.includes('tabindex="-1"'))).toHaveLength(
      2,
    );
    expect(textRuns(site('page-products'))).toContain('SCROLL ↓');
    expect(productsPage.match(/SCROLL/g)).toHaveLength(1);
  });

  it('「预约演示」在下面两屏各一个，去预约沟通页', () => {
    for (const name of [
      'page-products-ads',
      'page-products-creators',
    ] as const) {
      expect(site(name), name).toMatch(
        new RegExp(
          `<a[^>]*class="demo-button[^"]*"[^>]*href="${CONTACT_CTA.href}"[^>]*>\\s*预约演示`,
        ),
      );
    }
    expect(site('page-products')).not.toContain('预约演示');
  });

  it('画布的缩放比例在 <head> 里用内联脚本算，不引外部脚本', () => {
    for (const page of [productsPage, aboutPage]) {
      const head = page.slice(0, page.indexOf('</head>'));

      expect(head).toMatch(/<script>[\s\S]*--home-scale[\s\S]*<\/script>/);
      expect(page).not.toMatch(/<script[^>]+src=["']https?:/i);
    }
  });
});

describe('我们的产品 · 第 2 屏：七个产品站成一圈', () => {
  const ringOf = (html: string) =>
    html.slice(html.indexOf('role="img"'), html.indexOf('01 / ClinkAI Ads'));

  const TONES: Record<string, string> = {
    '#2A2A28': 'dark',
    '#F3EEE2': 'cream',
    '#E8542F': 'orange',
  };

  /** 一张卡片落在屏幕上的样子：中心、大小、总的转角、明暗、模糊（都换算到画布上） */
  interface ScreenCard {
    layer: string;
    product: number;
    file: string;
    center: number[];
    size: number[];
    rotate: number;
    brightness: number;
    blur: number;
    tone: string;
    inkText: boolean;
    shadow: boolean;
    art: (number | undefined)[];
    artScale: string | undefined;
  }

  /** 「胜出」标签落在屏幕上的样子：右上角的位置、总的缩放、不透明度 */
  interface ScreenTag {
    product: number;
    corner: number[];
    scale: number;
    opacity: number;
  }

  const r = (value: number, digits = 2) =>
    Math.round(value * 10 ** digits) / 10 ** digits;

  /** 一叠外层：translate(x, y) scale(s)，filter 里的亮度和模糊，层级 */
  function stackOf(element: Element) {
    const tag = element.outerHTML.slice(0, element.outerHTML.indexOf('>') + 1);
    const [x = 0, y = 0, s = 1] = numbers(style(tag, 'transform') ?? '');
    const filter = style(tag, 'filter') ?? '';
    return {
      x,
      y,
      s,
      brightness: Number(/brightness\(([\d.]+)\)/.exec(filter)?.[1] ?? 1),
      blur: Number(/blur\(([\d.]+)px\)/.exec(filter)?.[1] ?? 0),
      z: Number(style(tag, 'z-index') ?? 0),
    };
  }

  const openTag = (element: Element) =>
    element.outerHTML.slice(0, element.outerHTML.indexOf('>') + 1);

  /**
   * 把一圈（设计稿或站点的 HTML）换算成屏幕上的卡片和标签，再按真正画出来的先后排好
   * （两层各自成组，层里按 z-index，同样的按出现的顺序）。设计稿和站点的写法不一样（内联样式和类名），
   * 比的是换算出来的结果
   */
  function screenRing(html: string, source: 'design' | 'site') {
    const document = new Window().document as unknown as Document;
    document.body.innerHTML = html;
    const ring = document.querySelector('[role="img"]')!;
    const layers = [...ring.children];
    const cards: ScreenCard[] = [];
    const tags: ScreenTag[] = [];
    const painted: {
      layer: number;
      z: number;
      order: number;
      card: ScreenCard;
    }[] = [];

    const cardFrom = (
      element: Element,
      stack: ReturnType<typeof stackOf>,
      fan: number[],
      layer: string,
      product: number,
    ): ScreenCard => {
      const tag = openTag(element);
      const art = openTag(element.children[0]!);
      const [left = 0, top = 0, width = 0, height = 0] = [
        px(tag, 'left'),
        px(tag, 'top'),
        px(tag, 'width'),
        px(tag, 'height'),
      ];
      const [dx = 0, dy = 0, turn = 0] = fan;
      const own = numbers(style(tag, 'transform') ?? '')[0] ?? 0;
      // 卡片中心先绕这一叠的中心转 fan 的角度、再平移，最后整叠缩放、平移
      const cx = left + width / 2;
      const cy = top + height / 2;
      const rad = (turn * Math.PI) / 180;
      const fx = cx * Math.cos(rad) - cy * Math.sin(rad) + dx;
      const fy = cx * Math.sin(rad) + cy * Math.cos(rad) + dy;
      const classes = (attribute(tag, 'class') ?? '').split(/\s+/);
      const ownFilter = style(tag, 'filter') ?? '';
      const ownBrightness = Number(
        /brightness\(([\d.]+)\)/.exec(ownFilter)?.[1] ?? 1,
      );
      return {
        layer,
        product,
        file: imageFiles(element.outerHTML)[0] ?? '',
        center: [r(stack.x + stack.s * fx, 1), r(stack.y + stack.s * fy, 1)],
        size: [r(width * stack.s, 1), r(height * stack.s, 1)],
        rotate: r(turn + own),
        brightness: r(stack.brightness * ownBrightness, 3),
        blur: r(stack.blur * stack.s, 3),
        tone:
          source === 'design'
            ? (TONES[style(tag, 'background') ?? ''] ?? '?')
            : (classes.find((name) => Object.values(TONES).includes(name)) ??
              '?'),
        inkText:
          source === 'design'
            ? style(tag, 'color') === '#1C1C1B'
            : classes.includes('ink-text'),
        shadow:
          source === 'design'
            ? style(tag, 'box-shadow') !== undefined
            : classes.includes('front'),
        art: [px(art, 'width'), px(art, 'height')],
        artScale: style(art, 'transform'),
      };
    };

    layers.forEach((layer, layerIndex) => {
      const name = layerIndex === 0 ? 'back' : 'front';
      [...layer.children].forEach((element, product) => {
        const stack = stackOf(element);
        for (const child of element.children) {
          const isTag = /胜出$/.test(child.textContent ?? '');
          if (isTag) {
            const tag = openTag(child);
            const [scale = 1] = numbers(
              (style(tag, 'transform') ?? '').replace('translateX(-100%)', ''),
            );
            tags.push({
              product,
              corner: [
                r(stack.x + stack.s * (px(tag, 'left') ?? 0), 1),
                r(stack.y + stack.s * (px(tag, 'top') ?? 0), 1),
              ],
              scale: r(stack.s * scale, 3),
              opacity: Number(style(tag, 'opacity') ?? 1),
            });
            continue;
          }
          // 后面的版本外面包着一层摊开用的（亮起来时 translate + rotate），胜出的那张没有
          const wrapped = name === 'back';
          const card = wrapped ? child.children[0]! : child;
          const fan = wrapped
            ? numbers(style(openTag(child), 'transform') ?? '')
            : [];
          const screen = cardFrom(card, stack, fan, name, product);
          cards.push(screen);
          painted.push({
            layer: layerIndex,
            z: stack.z,
            order: painted.length,
            card: screen,
          });
        }
      });
    });

    const paintOrder = painted
      .sort((a, b) => a.layer - b.layer || a.z - b.z || a.order - b.order)
      .map(({ card }) => card.file || `${card.product}:${card.layer}`);
    return { cards, tags, paintOrder, layers: layers.length };
  }

  it('整圈是一个带说明的 role="img"，里面的图 alt 都留空；说明是静态帧那一句', () => {
    const html = desktopView(site('page-products-ads'));
    const label =
      /<div[^>]*role="img"[^>]*aria-label="([^"]+)"/.exec(html)?.[1] ?? '';

    expect(html.match(/role="img"/g)).toHaveLength(1);
    expect(label).toBe(ADS_RING_STILL_LABEL);
    for (const { img } of images(ringOf(html))) {
      expect(img).toMatch(/\salt(?:=""|[\s>])/);
    }
    // 整屏的图都在这一圈里
    expect(images(ringOf(html))).toHaveLength(images(html).length);
  });

  it('分两层：下面一层只有七个产品后面的版本（各两张），上面一层只有七张胜出的和标签', () => {
    const design = screenRing(designFrame('page-products-ads'), 'design');
    const ours = screenRing(site('page-products-ads'), 'site');

    for (const ring of [design, ours]) {
      expect(ring.layers).toBe(2);
      expect(ring.cards.filter((card) => card.layer === 'back')).toHaveLength(
        14,
      );
      expect(ring.cards.filter((card) => card.layer === 'front')).toHaveLength(
        7,
      );
      expect(
        ring.cards.every((card) => card.shadow === (card.layer === 'front')),
      ).toBe(true);
      for (let product = 0; product < 7; product += 1) {
        expect(
          ring.cards.filter(
            (card) => card.product === product && card.layer === 'back',
          ),
        ).toHaveLength(2);
      }
    }
    // 站点上两层各自成组，下面一层的层级低
    const html = site('page-products-ads');
    expect(html).toMatch(/class="ring-layer back[^"]*"/);
    expect(html.indexOf('ring-layer back')).toBeLessThan(
      html.indexOf('ring-layer front'),
    );
  });

  it('静态帧下 21 张卡片落在屏幕上的位置、大小、转角、明暗、模糊、底色和缩放都和设计稿算出来的一样', () => {
    const design = screenRing(designFrame('page-products-ads'), 'design');
    const ours = screenRing(site('page-products-ads'), 'site');

    expect(design.cards).toHaveLength(21);
    expect(ours.cards).toEqual(design.cards);
  });

  it('画出来的先后（谁压着谁）和设计稿一样', () => {
    const design = screenRing(designFrame('page-products-ads'), 'design');
    const ours = screenRing(site('page-products-ads'), 'site');

    expect(ours.paintOrder).toEqual(design.paintOrder);
    // 胜出的七张都画在所有后面的版本之后
    expect(design.paintOrder.slice(14).sort()).toEqual(
      design.cards
        .filter((card) => card.layer === 'front')
        .map((card) => card.file)
        .sort(),
    );
  });

  it('「胜出」标签一共 7 处，跟着这一叠缩放：位置、大小、不透明度和设计稿算出来的一样', () => {
    const design = screenRing(designFrame('page-products-ads'), 'design');
    const ours = screenRing(desktopView(site('page-products-ads')), 'site');

    expect(design.tags).toHaveLength(7);
    expect(ours.tags).toEqual(design.tags);
    expect(
      textRuns(desktopView(site('page-products-ads'))).filter(
        (run) => run === '胜出',
      ),
    ).toHaveLength(7);
  });

  it('抠图在卡片里的位置和大小和设计稿一样', () => {
    const cutouts = (html: string) =>
      images(ringOf(html))
        .map(({ img }) => img)
        .filter(
          (img) => style(img, 'max-width') || px(img, 'left') !== undefined,
        )
        .map((img) => [
          imageFiles(img)[0],
          px(img, 'left'),
          px(img, 'top'),
          px(img, 'width'),
          px(img, 'height'),
          style(img, 'transform'),
        ]);

    const design = cutouts(designFrame('page-products-ads'));

    expect(design.map(([file]) => file)).toEqual([
      'dawn_cut_bag.webp',
      'halfmile_cut_shoe.webp',
    ]);
    expect(cutouts(site('page-products-ads'))).toEqual(design);
  });

  it('七个位置的数和 design/motion.md 第 2 屏的表一样', () => {
    const table = designMotion.slice(
      designMotion.indexOf('### 第 2 屏 ClinkAI Ads'),
      designMotion.indexOf('怎么转：'),
    );
    const row = (name: string) =>
      numbers(new RegExp(`\\| ${name} \\|([^\\n]+)`).exec(table)?.[1] ?? '');

    expect(RING_PLACES.map((p) => p.place)).toEqual(row('位置的值'));
    expect(RING_PLACES.map((p) => p.x)).toEqual(row('中心的横坐标'));
    expect(RING_PLACES.map((p) => p.height)).toEqual(row('胜出那张的高'));
    expect(RING_PLACES.map((p) => p.brightness)).toEqual(row('亮度'));
    expect(RING_PLACES.map((p) => p.blur)).toEqual(row('模糊（px）'));
  });

  it('这一屏不放结果数字：除了编号，没有别的数字', () => {
    const text = textRuns(site('page-products-ads'))
      .join(' ')
      .replace('01 / ClinkAI Ads', '');

    expect(text).not.toMatch(/\d/);
  });
});

describe('我们的产品 · 第 3 屏：四条达人画面', () => {
  const deckOf = (html: string) =>
    html.slice(html.indexOf('role="img"'), html.indexOf('<header'));

  // 设计稿里色点的颜色 → 状态（颜色见 tokens.css 的 --status-*-on-dark）
  const DOTS: Record<string, string> = {
    'rgba(230,228,223,0.55)': 'unknown',
    '#E6B450': 'wait',
    '#7FD39A': 'ok',
  };

  /** 一张卡片在画布上的样子和上面写的字 */
  function cardsOf(html: string, source: 'design' | 'site') {
    const document = new Window().document as unknown as Document;
    document.body.innerHTML = html;
    const deck = document.querySelector('[role="img"]')!;
    const cards = [...deck.children].filter(
      (element) => element.tagName !== 'TEMPLATE',
    );
    return cards.map((card) => {
      const tag = card.outerHTML.slice(0, card.outerHTML.indexOf('>') + 1);
      const [x, y, turn] = numbers(style(tag, 'transform') ?? '');
      const [grey, bright] = numbers(style(tag, 'filter') ?? '');
      // 账号名（标成英文的那个）外面那一块：账号名和「步骤加状态」那一行
      const handle = card.querySelector('[lang="en"]')!;
      const label = handle.parentElement!;
      const labelTag = label.outerHTML.slice(
        0,
        label.outerHTML.indexOf('>') + 1,
      );
      const dot =
        source === 'design'
          ? DOTS[
              (
                style(
                  [...label.querySelectorAll('span')].find((span) =>
                    span.getAttribute('style')?.includes('width: 7px'),
                  )!.outerHTML,
                  'background',
                ) ?? ''
              ).replaceAll(' ', '')
            ]
          : /status-tag (\w+)/.exec(label.innerHTML)?.[1];
      return {
        file: imageFiles(card.outerHTML)[0],
        box: [
          Math.round((px(tag, 'width') ?? 0) * 100) / 100,
          Math.round((px(tag, 'height') ?? 0) * 100) / 100,
          x,
          y,
          turn,
        ],
        look: [grey, bright],
        z: Number(style(tag, 'z-index')),
        tag: [px(labelTag, 'left'), px(labelTag, 'top')],
        handleSize: px(
          handle.outerHTML.slice(0, handle.outerHTML.indexOf('>') + 1),
          'font-size',
        ),
        words: textRuns(label.outerHTML),
        dot,
      };
    });
  }

  it('整屏的卡片是一个带说明的 role="img"，里面的图 alt 都留空；说明是静态帧那一句', () => {
    const html = desktopView(site('page-products-creators'));
    const label =
      /<div[^>]*role="img"[^>]*aria-label="([^"]+)"/.exec(html)?.[1] ?? '';

    expect(html.match(/role="img"/g)).toHaveLength(1);
    expect(label).toBe(CREATORS_DECK_STILL_LABEL);
    for (const { img } of images(deckOf(html))) {
      expect(img).toMatch(/\salt(?:=""|[\s>])/);
    }
    expect(images(deckOf(html))).toHaveLength(images(html).length);
  });

  it('静态帧的四张卡片：画面、位置、大小、转角、去色、亮度、叠放的先后，和卡片上的账号名、步骤、状态都和设计稿一样', () => {
    const design = cardsOf(designFrame('page-products-creators'), 'design');

    expect(design).toHaveLength(4);
    expect(cardsOf(site('page-products-creators'), 'site')).toEqual(design);
  });

  it('后四位达人在 <template> 里：静态帧里不渲染、不下载，场景模块用到时才放进来', () => {
    const html = site('page-products-creators');
    const template = templateContent(html, 'data-deck-waiting');

    expect(template).not.toBe('');
    expect(textRuns(template).filter((run) => run.startsWith('@'))).toEqual(
      DECK_CREATORS.slice(4).map((creator) => creator.handle),
    );
    expect(stillFrame(html)).not.toContain('@chargedmiles.co');
  });

  it('每张卡片两个画面（#78）：露着的那个照设计稿，另一个在卡片自己的 <template> 里——位置 3 露着带货作品、藏着平时的内容，别的反过来', () => {
    const document = new Window().document as unknown as Document;
    document.body.innerHTML = site('page-products-creators');
    const deck = document.querySelector('[data-deck]')!;
    const waiting = deck.querySelector<HTMLTemplateElement>(
      'template[data-deck-waiting]',
    )!;
    const cards = [
      ...deck.querySelectorAll(':scope > [data-deck-card]'),
      ...waiting.content.querySelectorAll('[data-deck-card]'),
    ];
    const fileOf = (element: Element | null | undefined) =>
      imageFiles(element?.outerHTML ?? '')[0];

    expect(cards).toHaveLength(8);
    for (const card of cards) {
      const creator =
        DECK_CREATORS[Number(card.getAttribute('data-deck-card'))]!;
      const shots = card.querySelector('[data-deck-shots]')!;
      const shown = [...shots.children].filter(
        (child) => child.tagName !== 'TEMPLATE',
      );
      const later = shots.querySelector('template')!.content.firstElementChild;
      const place = DECK_START[Number(card.getAttribute('data-deck-card'))];

      expect(shown, creator.handle).toHaveLength(1);
      if (place === 3) {
        expect(fileOf(shown[0]), creator.handle).toBe(creator.work);
        expect(fileOf(later), creator.handle).toBe(creator.daily);
      } else {
        expect(fileOf(shown[0]), creator.handle).toBe(creator.daily);
        expect(fileOf(later), creator.handle).toBe(creator.work);
      }
    }
  });

  it('四个位置的数和步骤、状态，和 design/motion.md 第 3 屏的表一样', () => {
    const section = designMotion.slice(
      designMotion.indexOf('### 第 3 屏 ClinkAI Creators'),
      designMotion.indexOf('### 两屏共用：要能停下来'),
    );
    const rows = [
      ...section.matchAll(
        /^\| ([0-3]) \| ([^|]+) \| ([^（|]+)（[^）]+） \|([^\n]+)$/gm,
      ),
    ];
    // 「已交稿」和「已确认」同一个绿点（#78）
    const STATUS: Record<string, string> = {
      未知: 'unknown',
      待确认: 'wait',
      已确认: 'ok',
      已交稿: 'ok',
    };

    expect(rows).toHaveLength(4);
    rows.forEach(([, place, step, status, rest = '']) => {
      const p = DECK_PLACES[Number(place)]!;
      const [x, y, w, turn, grey, bright, fs] = numbers(rest);
      expect([p.step, p.statusLabel, p.status]).toEqual([
        step!.trim(),
        status!.trim(),
        STATUS[status!.trim()],
      ]);
      expect([p.x, p.y, p.w, p.turn, p.grey, p.bright, p.fs]).toEqual([
        x,
        y,
        w,
        turn,
        grey,
        bright,
        fs,
      ]);
    });
  });

  it('八位达人的账号名、两个画面和出场顺序照 design/copy.md 的表（#78：平时的内容、带货作品）', () => {
    const section = designCopy.slice(
      designCopy.indexOf('### 第 3 屏 · ClinkAI Creators'),
      designCopy.indexOf('## 子页面 · 关于我们'),
    );
    // | 账号名 | 前三步：平时的内容 | 收作品：带货作品 | 带货的示例品牌 | 静态帧里在哪一步 |
    const rows = [
      ...section.matchAll(/^\| (@[^ |]+) \| `([^`]+)` \| ([^|]+) \|/gm),
    ];

    expect(rows).toHaveLength(8);
    expect(
      rows.map(([, handle, daily, work = '']) => {
        // 带货作品是视频的写成「视频 `creator-dew`，封面 `ugc_dew_video`（…）」
        const video = /^视频 `([^`]+)`，封面 `([^`]+)`/.exec(work.trim());
        return video
          ? {
              handle,
              daily: `${daily}.jpg`,
              work: `${video[2]}.jpg`,
              video: video[1],
            }
          : {
              handle,
              daily: `${daily}.jpg`,
              work: `${/`([^`]+)`/.exec(work)?.[1]}.jpg`,
            };
      }),
    ).toEqual(DECK_CREATORS);
  });

  it('静态帧里每位在哪一步照 design/copy.md 的表', () => {
    const section = designCopy.slice(
      designCopy.indexOf('### 第 3 屏 · ClinkAI Creators'),
      designCopy.indexOf('## 子页面 · 关于我们'),
    );
    const steps = [
      ...section.matchAll(/^\| @[^|]+\|[^|]+\|[^|]+\|[^|]+\| ([^|]+) \|$/gm),
    ].map(([, step = '']) => step.trim());

    expect(steps).toEqual(
      DECK_START.map((place) =>
        place === null ? '不在，等着进场' : DECK_PLACES[place]!.step,
      ),
    );
  });

  it('这一屏不放数字：除了编号「02」，没有别的数字', () => {
    const text = textRuns(site('page-products-creators'))
      .join(' ')
      .replace('02 / 达人合作', '');

    expect(text).not.toMatch(/\d/);
  });
});

describe('关于我们', () => {
  it('页面标题照设计稿，只有一屏', () => {
    expect(aboutPage).toContain('<html lang="zh-CN">');
    expect(aboutPage).toContain('<title>ClinkAI 关于我们</title>');
    expect(aboutPage.match(/data-screen="[^"]+"/g)).toEqual([
      'data-screen="page-about"',
    ]);
  });

  it('页面的描述是大标题下面的介绍', () => {
    const description =
      /<meta[^>]*name="description"[^>]*content="([^"]+)"/.exec(
        aboutPage,
      )?.[1] ?? '';

    expect(description).toMatch(/^ClinkAI 是一支帮品牌做海外市场的增长团队，/);
    expect(textRuns(site('page-about'))).toContain(description);
  });

  it('只有一个一级标题；英文大标题标成英文，句号是装饰', () => {
    const heading =
      /<h1[^>]*lang="en"[\s\S]*?<\/h1>/.exec(desktopView(aboutPage))?.[0] ?? '';

    expect(desktopView(aboutPage).match(/<h1\b/g)).toHaveLength(1);
    expect(phoneView(aboutPage).match(/<h1\b/g)).toHaveLength(1);
    expect(textRuns(heading)).toEqual(['WHO', 'WE ARE']);
    expect(heading).toMatch(
      /<span[^>]*class="period[^"]*"[^>]*aria-hidden="true"/,
    );
  });

  it('普通页头，「关于我们」标成当前页，链接都在 Tab 顺序里', () => {
    const header = /<header\b[\s\S]*?<\/header>/.exec(aboutPage)?.[0] ?? '';

    expect(aboutPage.match(/<header\b/g)).toHaveLength(1);
    expect(header).toMatch(
      /class="[^"]*\bsite-header\b[^"]*\bplain\b[^"]*\bink\b/,
    );
    expect(header.match(/aria-current="page"/g)).toHaveLength(1);
    expect(header).toMatch(/aria-current="page"[^>]*>\s*关于我们 ↗/);
    expect(header).not.toContain('tabindex');
    expect(header).not.toMatch(/<header\b[^>]*aria-hidden/);
  });

  it('右边六行清单，编号从 01 到 06', () => {
    const list =
      /<ul[^>]*aria-label="我们做的六件事"[\s\S]*?<\/ul>/.exec(
        aboutPage,
      )?.[0] ?? '';
    const rows = [...list.matchAll(/<li\b[\s\S]*?<\/li>/g)].map(([row]) =>
      textRuns(row),
    );

    expect(rows.map(([no, name]) => `${no} ${name}`)).toEqual([
      '01 策略',
      '02 品牌',
      '03 广告',
      '04 达人',
      '05 内容',
      '06 结论',
    ]);
    for (const row of rows) expect(row).toHaveLength(3);
  });

  it('角落部件：有圆点和菜单按钮，没有 SCROLL；这一页没有图', () => {
    expect(aboutPage).toContain('sound-dot');
    expect(
      withoutPhoneCorners(aboutPage).match(
        /<button\b[^>]*aria-label="打开菜单"/g,
      ),
    ).toHaveLength(1);
    expect(aboutPage).not.toContain('SCROLL');
    expect(aboutPage).not.toMatch(/<img\b/);
  });
});

describe('增长服务（W-05，#83）', () => {
  /** design/copy.md「子页面 · 增长服务」那一节里的每一行（去掉行首的「- 」和行尾括号里的说明） */
  function copyLines(): string[] {
    const start = designCopy.indexOf('## 子页面 · 增长服务');
    const section = designCopy.slice(
      start,
      designCopy.indexOf('\n## ', start + 1),
    );
    expect(start, 'copy.md 里没有「子页面 · 增长服务」').toBeGreaterThan(-1);
    return section
      .split('\n')
      .filter((line) => line.startsWith('- '))
      .map((line) => line.slice(2).replace(/（[^）]*）$/, ''));
  }

  it('src/data/services.ts 的文字一字不差地照抄 design/copy.md 那一节，顺序也一样', () => {
    expect(copyLines()).toEqual([
      `页面标题：${SERVICES_TITLE}`,
      `描述：${SERVICES_DESCRIPTION}`,
      ...SERVICES_HEADING,
      SERVICES_INTRO,
      ...SERVICES_ROWS.flatMap((row) => [
        row.no,
        row.name,
        row.label,
        row.text,
      ]),
    ]);
  });

  it('页面标题照 copy.md，只有一屏', () => {
    expect(servicesPage).toContain('<html lang="zh-CN">');
    expect(servicesPage).toContain('<title>ClinkAI 增长服务</title>');
    expect(servicesPage.match(/data-screen="[^"]+"/g)).toEqual([
      'data-screen="page-services"',
    ]);
  });

  it('页面的描述照 copy.md，就是大标题下面的那一句', () => {
    const description =
      /<meta[^>]*name="description"[^>]*content="([^"]+)"/.exec(
        servicesPage,
      )?.[1] ?? '';

    expect(description).toBe(
      '做你的海外市场部：你管产品和预算，其余的交给我们。',
    );
    expect(textRuns(site('page-services'))).toContain(description);
  });

  it('只有一个一级标题；英文大标题标成英文，句号是装饰', () => {
    const heading =
      /<h1[^>]*lang="en"[\s\S]*?<\/h1>/.exec(desktopView(servicesPage))?.[0] ??
      '';

    expect(desktopView(servicesPage).match(/<h1\b/g)).toHaveLength(1);
    expect(phoneView(servicesPage).match(/<h1\b/g)).toHaveLength(1);
    expect(textRuns(heading)).toEqual(['WE RUN IT', 'FOR YOU']);
    expect(heading).toMatch(
      /<span[^>]*class="period[^"]*"[^>]*aria-hidden="true"/,
    );
  });

  it('普通页头，「增长服务」标成当前页，链接都在 Tab 顺序里', () => {
    const header = /<header\b[\s\S]*?<\/header>/.exec(servicesPage)?.[0] ?? '';

    expect(servicesPage.match(/<header\b/g)).toHaveLength(1);
    expect(header).toMatch(
      /class="[^"]*\bsite-header\b[^"]*\bplain\b[^"]*\bink\b/,
    );
    expect(header.match(/aria-current="page"/g)).toHaveLength(1);
    expect(header).toMatch(
      /href="\/services\/"[^>]*aria-current="page"[^>]*>\s*增长服务 ↗/,
    );
    expect(header).not.toContain('tabindex');
    expect(header).not.toMatch(/<header\b[^>]*aria-hidden/);
  });

  it('两行分工：编号、英文大字（标成英文）加中文、右边一句说明；大字不是链接', () => {
    const list = /<ul\b[\s\S]*?<\/ul>/.exec(site('page-services'))?.[0] ?? '';
    const rows = [...list.matchAll(/<li\b[\s\S]*?<\/li>/g)].map(([row]) => row);

    expect(rows.map((row) => textRuns(row))).toEqual([
      ['01', 'YOU', '你', '给产品和样品、定预算、给账号权限、审内容、拍板。'],
      ['02', 'US', '我们', '六层都自己做：可以全交给我们，也可以只挑几层。'],
    ]);
    for (const row of rows) {
      expect(row).toMatch(/<h2\b[^>]*>\s*<span\b[^>]*lang="en"/);
      expect(row).not.toMatch(/<a\b/);
    }
  });

  it('没有动效、没有 SCROLL：不接场景，不引脚本，角落只有圆点和菜单按钮；这一页没有图和视频', () => {
    expect(servicesPage).not.toContain('data-scene');
    expect(servicesPage).not.toContain('SCROLL');
    expect(servicesPage).toContain('sound-dot');
    expect(
      withoutPhoneCorners(servicesPage).match(
        /<button\b[^>]*aria-label="打开菜单"/g,
      ),
    ).toHaveLength(1);
    expect(servicesPage).not.toMatch(/<(img|video|picture)\b/);
  });

  it('页面上不写「代运营」（copy.md：用户定）', () => {
    expect(textRuns(servicesPage).join(' ')).not.toContain('代运营');
  });
});

describe('【待填】：关于我们底部的四项事实', () => {
  const FILLED = {
    founded: '年份（测试用）',
    team: '人数（测试用）',
    office: '城市（测试用）',
    platforms: '平台（测试用）',
  };
  const text = (html: string) => textRuns(html).join(' ');

  it('设计稿里这一块是四个标签加四个【待填】', () => {
    const block = FACTS_BLOCK.exec(designFrame('page-about'))?.[0] ?? '';

    expect(textRuns(block)).toEqual([
      '成立',
      '【待填：年份】',
      '团队',
      '【待填：人数】',
      '办公地',
      '【待填：城市】',
      '投放平台',
      '【待填：如 Meta / Google / TikTok】',
    ]);
    expect(Object.values(ABOUT_FACT_LABELS)).toEqual(
      textRuns(block).filter((run) => !run.startsWith('【待填')),
    );
  });

  it('四项现在都还没补齐', () => {
    expect(Object.values(ABOUT_FACTS)).toEqual([null, null, null, null]);
  });

  it('没补齐时整块不渲染，页面上没有【待填】字样，也没有那四个标签', async () => {
    const html = await container.renderToString(AboutFacts);

    expect(html.trim()).toBe('');
    expect(aboutPage).not.toContain('待填');
    expect(aboutPage).not.toContain('about-facts');
    expect(aboutPage).not.toMatch(/<dl\b/);
    for (const label of Object.values(ABOUT_FACT_LABELS)) {
      expect(textRuns(aboutPage)).not.toContain(label);
    }
  });

  it.each([
    ['只补了三项', { ...FILLED, platforms: null }],
    ['有一项是空字符串', { ...FILLED, team: '' }],
    ['有一项只有空格', { ...FILLED, office: '  ' }],
    ['一项都没补', ABOUT_FACTS],
  ])('%s：仍然整块不渲染', async (_, facts) => {
    const html = await container.renderToString(AboutFacts, {
      props: { facts },
    });

    expect(html.trim()).toBe('');
  });

  it('四项都补齐后按设计稿显示四列：标签在上，内容在下', async () => {
    const html = await container.renderToString(AboutFacts, {
      props: { facts: FILLED },
    });

    expect(html).toMatch(/^\s*<dl\b/);
    expect(html.match(/<dt\b/g)).toHaveLength(4);
    expect(html.match(/<dd\b/g)).toHaveLength(4);
    expect(text(html)).toBe(
      '成立 年份（测试用） 团队 人数（测试用） 办公地 城市（测试用） 投放平台 平台（测试用）',
    );
  });
});

describe('页头里指向这三个页面的链接', () => {
  const href = (key: string) =>
    NAV_ITEMS.find((item) => item.key === key)?.href;

  it('「增长服务」「我们的产品」「关于我们」是真实地址', () => {
    expect(href('services')).toBe('/services/');
    expect(href('products')).toBe('/products/');
    expect(href('about')).toBe('/about/');
  });

  it('三个页面的页头里都是这三个地址', () => {
    for (const page of [servicesPage, productsPage, aboutPage]) {
      expect(page).toMatch(/<a[^>]*href="\/services\/"[^>]*>\s*增长服务 ↗/);
      expect(page).toMatch(/<a[^>]*href="\/products\/"[^>]*>\s*我们的产品 ↗/);
      expect(page).toMatch(/<a[^>]*href="\/about\/"[^>]*>\s*关于我们 ↗/);
    }
  });
});

describe('子页面：图片走站点统一的图片管线', () => {
  it.each(PRODUCT_SCREENS)(
    '%s：每张图都有 AVIF、WebP、宽高和 alt，不直接引原图',
    (name) => {
      for (const { img, picture } of images(site(name))) {
        expect(picture, img).toMatch(/<source[^>]*type="image\/avif"/);
        expect(img).toMatch(/\ssrcset="/);
        expect(img).toMatch(/\swidth="\d+"/);
        expect(img).toMatch(/\sheight="\d+"/);
        // 空的 alt 会被输出成不带值的属性
        expect(img).toMatch(/\salt[\s=>]/);
      }
    },
  );

  it('第 1 屏只有字，下面两屏的图全部延迟加载', () => {
    expect(images(site('page-products'))).toHaveLength(0);
    // 第 3 屏八位各两个画面（#78），没露着的和后四位的在 <template> 里，也是延迟加载；
    // @meili.mornings 的带货作品是视频，算的是垫在下面的封面图。
    // 手机那一份（P-02）同样多：第 2 屏七叠、第 3 屏八位，也都是延迟加载
    expect(images(desktopView(productsPage))).toHaveLength(21 + 16);
    expect(images(productsPage)).toHaveLength(2 * (21 + 16));
    for (const { img } of images(productsPage)) {
      expect(img).toContain('loading="lazy"');
    }
  });
});

describe('子页面：素材和文案的规则', () => {
  const assets = new Map(
    manifest.assets.map((asset) => [asset.file.split('/').pop()!, asset]),
  );

  /** 一屏用到的图和视频（<template> 里的也算） */
  const mediaOf = (name: ScreenName) =>
    new Set([...imageFiles(site(name)), ...videoFiles(site(name))]);

  it.each(PRODUCT_SCREENS)(
    '%s：每个素材都在图片清单里登记了用在这一屏',
    (name) => {
      for (const file of mediaOf(name)) {
        expect(assets.get(file)?.usedIn, `${name} 的 ${file}`).toContain(name);
      }
    },
  );

  it('清单里登记用在这几屏的图和视频，页面上都用到了', () => {
    for (const name of PRODUCT_SCREENS) {
      const listed = manifest.assets
        .filter((asset) => asset.usedIn.includes(name))
        .map((asset) => asset.file.split('/').pop()!)
        .sort();

      expect([...mediaOf(name)].sort(), name).toEqual(listed);
    }
  });

  it('第 2 屏（广告）只用广告图片和产品抠图，不放达人素材', () => {
    const files = new Set(imageFiles(site('page-products-ads')));

    expect(files.size).toBe(21);
    for (const file of files) {
      expect(['ad-image', 'product-cutout'], file).toContain(
        assets.get(file)?.kind,
      );
    }
  });

  it('第 3 屏只用达人画面，八位都在；清单里登记了账号名的，和卡片上的一致', () => {
    const html = desktopView(site('page-products-creators'));
    const cards = [
      ...html.matchAll(
        /<div\b[^>]*data-deck-card="\d"[^>]*>([\s\S]*?)<\/span>\s*<\/span>\s*<\/span>\s*<\/div>/g,
      ),
    ].map(([card = '']) => card);

    expect(cards).toHaveLength(8);
    for (const card of cards) {
      const handle = textRuns(card).find((run) => run.startsWith('@'));
      // 两个画面（#78）都是达人画面，登记了账号名的都是这一位
      const files = imageFiles(card);
      expect(files, handle).toHaveLength(2);
      for (const file of files) {
        const asset = assets.get(file);
        expect(asset?.kind, `${handle} 的 ${file}`).toBe('creator-video-frame');
        if (asset && 'creatorHandle' in asset) {
          expect(handle, file).toBe(asset.creatorHandle);
        }
      }
    }
  });

  it('产品页的静态帧里没有视频；唯一的视频是 @meili.mornings 的带货作品，在她卡片的 <template> 里，静音、不显示控制条、不自己加载、webm 在前（#78）', () => {
    expect(stillFrame(productsPage)).not.toMatch(/<video\b/);
    // 手机那一份卡片里也有一份（P-02），同样在她卡片的 <template> 里
    expect(productsPage.match(/<video\b[\s\S]*?<\/video>/g)).toHaveLength(2);
    const videos =
      desktopView(productsPage).match(/<video\b[\s\S]*?<\/video>/g) ?? [];
    expect(videos).toHaveLength(1);
    const [video = ''] = videos;
    const open = /<video\b[^>]*>/.exec(video)![0];

    expect(open).toMatch(/\smuted\b/);
    expect(open).toMatch(/\sloop\b/);
    expect(open).toContain('preload="none"');
    expect(open).not.toMatch(/\s(controls|autoplay)\b/);
    // 什么时候播由场景模块办，ExampleVideo 自己的脚本不管它
    expect(open).not.toContain('data-example-video');
    expect(videoFiles(video)).toEqual(['creator-dew.webm', 'creator-dew.mp4']);
    const document = new Window().document;
    document.body.innerHTML = productsPage;
    const host = [...document.querySelectorAll('template')].find((template) =>
      template.content.querySelector('video'),
    )!;
    expect(host.hasAttribute('data-deck-later')).toBe(true);
    expect(
      host
        .closest('[data-deck-card]')
        ?.querySelector('[data-deck-handle]')
        ?.textContent?.trim(),
    ).toBe('@meili.mornings');
  });

  it.each(['page-products-ads', 'page-products-creators'] as const)(
    '%s：虚构品牌内容旁边标了「示例」',
    (name) => {
      expect(textRuns(site(name)).join(' ')).toContain('示例');
    },
  );

  it('不出现不能写的话', () => {
    const text = textRuns(productsPage + aboutPage + servicesPage).join(' ');

    for (const word of ['飞轮', '越用越准', '品类经验库', '复盘']) {
      expect(text).not.toContain(word);
    }
  });
});

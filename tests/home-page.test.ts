import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';
import { beforeAll, describe, expect, it } from 'vitest';
import manifest from '../design/assets/manifest.json';
import { NAV_ITEMS, type NavKey } from '../src/data/site';
import CreatorsScreen from '../src/home/CreatorsScreen.astro';
import EndingScreen from '../src/home/EndingScreen.astro';
import HeroScreen from '../src/home/HeroScreen.astro';
import LayersScreen from '../src/home/LayersScreen.astro';
import WallRenewScreen from '../src/home/WallRenewScreen.astro';
import { exampleImageFiles } from '../src/media/catalog';
import { HERO_BOARD_IMAGES } from '../src/media/hero';
import { preparePicture } from '../src/media/picture';
import IndexPage from '../src/pages/index.astro';
import {
  RENEW_ROUNDS_CAPTION,
  RENEW_STILL_ROUND,
  renewLiveLabel,
} from '../src/data/wall';
import { versionWall } from '../src/wall';

// 首页静态版（P-01）：每一屏就是 design/screens/ 里对应文件的那一帧。
// 这里把站点渲染出来的每一屏和设计稿的 HTML 源对照：文字、无障碍说明、用到的图片和视频。
// 版本墙（W-01）的 HTML 里另有一份动效版的墙（每格三面，动效模式下才显示），对照静态帧时先拿掉它；
// 首屏（#62）的 <template data-hero-live> 也是动效版才放进页面的，一样先拿掉。
// 位置、颜色、字号这些样式上的对照靠截图（PR 里附图；进 CI 的截图对比是 P-07）。

const designScreens = import.meta.glob<string>('../design/screens/0*.html', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const SCREENS = [
  { name: '01-hero', component: HeroScreen },
  { name: '02-wall-renew', component: WallRenewScreen },
  { name: '04-creators', component: CreatorsScreen },
  { name: '05-layers', component: LayersScreen },
  { name: '06-ending', component: EndingScreen },
] as const;

type ScreenName = (typeof SCREENS)[number]['name'];
const NAMES = SCREENS.map((screen) => screen.name);

/** 设计稿某一屏 <body> 里的内容 */
function designFrame(name: ScreenName): string {
  const html = designScreens[`../design/screens/${name}.html`];
  if (!html) throw new Error(`设计稿里没有 ${name}.html`);
  return html.slice(html.indexOf('<body>') + '<body>'.length);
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

/**
 * <img> 和视频的 <source> 用到的文件名，按出现的顺序。
 * <picture> 里的 <source> 写的是 srcset，不在这里算：它和里面那个 <img> 是同一张图。
 */
function mediaFiles(html: string): string[] {
  return [...html.matchAll(/<(?:img|source)\b[^>]*?\ssrc="([^"]+)"/g)].map(
    (match) => {
      const src = decode(match[1]!);
      return fileBySrc.get(src) ?? src.split('/').pop()!.split('?')[0]!;
    },
  );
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

let container: AstroContainer;
const rendered = new Map<ScreenName, string>();
const renderedFull = new Map<ScreenName, string>();
let page = '';

/**
 * 动效版才有的那一份拿掉，剩下静态帧：版本墙的 [data-wall-depth]（每格三面的墙和它的「胜出」），
 * 首屏的 <template data-hero-live>（板上一直在动的东西、黑点、图例说明）
 */
function withoutLive(html: string): string {
  const document = new Window().document;
  document.body.innerHTML = html;
  for (const live of document.querySelectorAll(
    '[data-wall-depth], template[data-hero-live]',
  )) {
    live.remove();
  }
  return document.body.innerHTML;
}

beforeAll(async () => {
  for (const file of exampleImageFiles) {
    fileBySrc.set((await preparePicture(file)).src, file);
  }
  container = await AstroContainer.create();
  for (const screen of SCREENS) {
    const html = await container.renderToString(screen.component);
    renderedFull.set(screen.name, html);
    rendered.set(screen.name, withoutLive(html));
  }
  page = await container.renderToString(IndexPage);
});

const site = (name: ScreenName) => rendered.get(name)!;

describe('首页：每一屏照抄设计稿', () => {
  it('交接包里有这 5 个文件（防止读错路径导致空比空）', () => {
    for (const name of NAMES) {
      expect(textRuns(designFrame(name)).length, name).toBeGreaterThan(10);
    }
  });

  it.each(NAMES)('%s：读得到的文字一字不差，顺序也一样', (name) => {
    expect(textRuns(site(name))).toEqual(textRuns(designFrame(name)));
  });

  it.each(NAMES)('%s：无障碍说明和设计稿一致', (name) => {
    expect(descriptions(site(name))).toEqual(descriptions(designFrame(name)));
  });

  it.each(NAMES)('%s：用到的图片和视频与设计稿一致，顺序也一样', (name) => {
    expect(mediaFiles(site(name))).toEqual(mediaFiles(designFrame(name)));
  });

  it('图片和视频的地址是站点自己的，不指向交接包', () => {
    expect(page).not.toContain('../assets/');
    expect(page).not.toContain('design/');
  });
});

describe('首页：屏的顺序和结构', () => {
  it('中文文档骨架', () => {
    expect(page).toContain('<html lang="zh-CN">');
    expect(page).toContain('<title>ClinkAI</title>');
  });

  it('5 屏按顺序排：首屏、版本墙、达人、其余四层、结尾', () => {
    const order = [...page.matchAll(/data-screen="([^"]+)"/g)].map(
      (match) => match[1],
    );

    expect(order).toEqual(NAMES);
  });

  it('页头的「增长服务」到首屏，「作品」到版本墙：带着首页的地址，锚点在首页上各一个', () => {
    const href = (key: NavKey) =>
      NAV_ITEMS.find((item) => item.key === key)?.href;
    const position = (needle: string) => {
      const index = page.indexOf(needle);
      expect(index, needle).toBeGreaterThan(-1);
      return index;
    };

    // 带着首页的地址：在子页面上点也能到首页的那一屏
    expect(href('services')).toBe('/#services');
    expect(href('work')).toBe('/#work');
    expect(site('01-hero')).toContain('href="/#services"');
    expect(site('01-hero')).toContain('href="/#work"');

    expect(page.match(/\sid="services"/g)).toHaveLength(1);
    expect(page.match(/\sid="work"/g)).toHaveLength(1);
    // 锚点各包着一屏：services 在首屏前面，work 在首屏和版本墙之间
    expect(position('id="services"')).toBeLessThan(
      position('data-screen="01-hero"'),
    );
    expect(position('id="work"')).toBeGreaterThan(
      position('data-screen="01-hero"'),
    );
    expect(position('id="work"')).toBeLessThan(
      position('data-screen="02-wall-renew"'),
    );
  });

  it('只有一个一级标题，在首屏', () => {
    expect(page.match(/<h1\b/g)).toHaveLength(1);
    expect(site('01-hero')).toMatch(/<h1\b/);
  });

  it('只有首屏的页头是真页头，其余几屏的对读屏软件隐藏、不进 Tab 顺序', () => {
    const headers = page.match(/<header\b[^>]*>/g) ?? [];
    const hidden = headers.filter((tag) => tag.includes('aria-hidden="true"'));

    expect(headers).toHaveLength(5);
    expect(hidden).toHaveLength(4);
    expect(site('01-hero')).not.toMatch(/<header\b[^>]*aria-hidden/);
    expect(site('01-hero')).not.toContain('tabindex');

    for (const name of NAMES.slice(1)) {
      const header = /<header\b[\s\S]*?<\/header>/.exec(site(name))?.[0] ?? '';
      const links = header.match(/<a\b[^>]*>/g) ?? [];

      expect(links, name).toHaveLength(6);
      for (const link of links) expect(link, name).toContain('tabindex="-1"');
    }
  });

  it('菜单按钮照设计稿：结尾屏没有，其余每屏一个，只有首屏的进 Tab 顺序', () => {
    const buttons = page.match(/<button\b[^>]*>/g) ?? [];

    expect(buttons).toHaveLength(4);
    expect(buttons.filter((tag) => tag.includes('tabindex="-1"'))).toHaveLength(
      3,
    );
    expect(site('06-ending')).not.toMatch(/<button\b/);
  });

  it('画布的缩放比例在 <head> 里用内联脚本算，不引外部脚本', () => {
    const head = page.slice(0, page.indexOf('</head>'));

    expect(head).toMatch(/<script>[\s\S]*--home-scale[\s\S]*<\/script>/);
    expect(page).not.toMatch(/<script[^>]+src=["']https?:/i);
  });
});

describe('首页：数量从数据里数，不手写', () => {
  const { versions } = versionWall.counts;

  it('版本墙：静态帧里轮数是 2，第二行是「每一轮的结果……」', () => {
    const runs = textRuns(site('02-wall-renew'));

    expect(runs).toContain(String(RENEW_STILL_ROUND));
    expect(runs).toContain(RENEW_ROUNDS_CAPTION);
  });

  it('版本墙：动效版的无障碍说明里，版本数读版本墙的计数', () => {
    expect(versions).toBe(40);
    expect(renderedFull.get('02-wall-renew')).toContain(
      `aria-label="${renewLiveLabel(versions)}"`,
    );
  });
});

describe('版本墙：动效版那一份', () => {
  const live = () => {
    const document = new Window().document;
    document.body.innerHTML = renderedFull.get('02-wall-renew')!;
    return document.querySelector('[data-wall-depth]')!;
  };

  it('40 格，每格三面；第 2、3 轮那两面藏着', () => {
    const tiles = live().querySelectorAll('[data-wall-live] > [data-tile]');
    expect(tiles).toHaveLength(40);
    for (const tile of tiles) {
      const faces = [...tile.querySelectorAll(':scope > [data-face]')];
      expect(faces.map((face) => face.hasAttribute('hidden'))).toEqual([
        false,
        true,
        true,
      ]);
    }
  });

  it('无障碍说明是动效版那一句，以「示例」开头；「胜出」对读屏隐藏', () => {
    const wall = live().querySelector('[data-wall-live]')!;
    expect(wall.getAttribute('role')).toBe('img');
    expect(wall.getAttribute('aria-label')).toMatch(/^示例：/);
    expect(
      live().querySelector('[data-wall-badge]')!.getAttribute('aria-hidden'),
    ).toBe('true');
  });

  it('图都走图片管线、延迟加载：三轮 70 张，没有一张进首屏的立即加载', () => {
    const html = live().innerHTML;
    const shown = images(html);
    expect(new Set(mediaFiles(html)).size).toBe(70);
    for (const { img, picture } of shown) {
      expect(picture, img).toMatch(/<source[^>]*type="image\/avif"/);
      expect(img).toContain('loading="lazy"');
      expect(img).not.toContain('fetchpriority');
    }
  });
});

describe('首页：图片走站点统一的图片管线', () => {
  it.each(NAMES)(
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

  it('只有首屏叠板上的三张立即加载，其余全部延迟加载', () => {
    const eager = images(page).filter(
      ({ img }) => !img.includes('loading="lazy"'),
    );

    expect(mediaFiles(eager.map(({ img }) => img).join(''))).toEqual([
      ...HERO_BOARD_IMAGES,
    ]);
    for (const { img } of eager) {
      expect(img).toContain('fetchpriority="high"');
    }
    expect(images(page).length).toBeGreaterThan(80);
  });
});

describe('首页：素材和文案的规则', () => {
  const assets = new Map(
    manifest.assets.map((asset) => [asset.file.split('/').pop()!, asset]),
  );
  const AD_SCREENS: ScreenName[] = ['02-wall-renew'];

  it.each(NAMES)('%s：每个素材都在图片清单里登记了用在这一屏', (name) => {
    for (const file of new Set(mediaFiles(renderedFull.get(name)!))) {
      expect(assets.get(file)?.usedIn, `${name} 的 ${file}`).toContain(name);
    }
  });

  it.each(AD_SCREENS)('%s（广告屏）只用广告图片和产品图', (name) => {
    for (const file of new Set(mediaFiles(renderedFull.get(name)!))) {
      expect(['ad-image', 'product-cutout'], `${name} 的 ${file}`).toContain(
        assets.get(file)?.kind,
      );
    }
  });

  it('达人视频只出现在达人屏', () => {
    for (const name of NAMES) {
      const videos = mediaFiles(site(name)).filter(
        (file) => assets.get(file)?.kind === 'creator-video',
      );

      expect(videos, name).toHaveLength(name === '04-creators' ? 2 : 0);
      if (name !== '04-creators') expect(site(name)).not.toMatch(/<video\b/);
    }
  });

  // 首屏叠板上也有虚构品牌的内容，但设计稿这一帧没有「示例」标注；已在 Issue #12 里报给设计侧
  it.each([...AD_SCREENS, '04-creators'] as const)(
    '%s：虚构品牌内容旁边标了「示例」',
    (name) => {
      expect(textRuns(site(name)).join(' ')).toContain('示例');
    },
  );

  it('不出现不能写的话', () => {
    const text = textRuns(page).join(' ');

    for (const word of ['飞轮', '越用越准', '品类经验库', '复盘']) {
      expect(text).not.toContain(word);
    }
  });
});

// 播放规则和三条退路是 ExampleVideo 的事（src/media/video.test.ts）；这里只查 04 屏用对了
describe('04 屏中间的视频', () => {
  const video = () =>
    /<video\b[^>]*>[\s\S]*?<\/video>/.exec(site('04-creators'))?.[0] ?? '';
  const openTag = () => /<video\b[^>]*>/.exec(video())?.[0] ?? '';

  it('静音、循环、内联播放，不显示控制条', () => {
    expect(openTag()).toMatch(/\smuted\b/);
    expect(openTag()).toMatch(/\sloop\b/);
    expect(openTag()).toMatch(/\splaysinline\b/);
    expect(openTag()).not.toMatch(/\scontrols\b/);
  });

  it('进入视口前不加载，也不靠 autoplay 属性自己播', () => {
    expect(openTag()).toContain('preload="none"');
    expect(openTag()).not.toMatch(/\sautoplay\b/);
  });

  it('webm 在前、mp4 在后，两个都带', () => {
    const sources = [...video().matchAll(/<source\b[^>]*>/g)].map(
      (match) => match[0],
    );

    expect(sources).toHaveLength(2);
    expect(sources[0]).toMatch(/creator-pebble\.webm"[^>]*type="video\/webm"/);
    expect(sources[1]).toMatch(/creator-pebble\.mp4"[^>]*type="video\/mp4"/);
  });

  it('下面垫着封面图：视频不显示时看到的就是它', () => {
    const html = site('04-creators');
    const cover = html.indexOf('alt="示例达人视频的封面');

    expect(cover).toBeGreaterThan(-1);
    expect(cover).toBeLessThan(html.indexOf('<video'));
    expect(mediaFiles(html.slice(0, html.indexOf('<video'))).at(-1)).toBe(
      'ugc_pebble.jpg',
    );
  });
});

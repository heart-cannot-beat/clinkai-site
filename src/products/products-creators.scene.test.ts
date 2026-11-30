import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Gsap, SceneTimeline } from '../scenes/define';
import { sceneBootScript } from '../scenes/boot';
import { sceneLoaders } from '../scenes/registry';
import ProductsPage from '../pages/products.astro';
import ProductsCreatorsScreen from './ProductsCreatorsScreen.astro';
import scene from './products-creators.scene';
import {
  CREATORS,
  MINOR_STARS,
  SKY_STARS,
  SKY_TWINKLE,
  STAR_MAP_SCENE_LENGTH,
} from './star-map';
import {
  ANIMATED_STATUS_ATTRIBUTE,
  mountStarMap,
  STAR_MAP_LIVE_ATTRIBUTE,
  TWINKLE_CLASS,
  type StageEnvironment,
} from './star-map-stage';

// 产品页第 3 屏星图的动效（M-09）接到页面上：场景外壳、写到页面上的每一帧、读屏、
// 一直在动的那部分什么时候跑、退回静态帧时原样放回。动法本身（和小样逐帧对照）在 star-map-motion.test.ts。

let screenHtml = '';
let productsPage = '';

beforeAll(async () => {
  const container = await AstroContainer.create();
  screenHtml = await container.renderToString(ProductsCreatorsScreen);
  productsPage = await container.renderToString(ProductsPage);
});

/** 假的浏览器环境：帧由测试一帧一帧推，视口和页面可见性由测试来切 */
function fakeEnvironment() {
  const frames = new Map<number, (now: number) => void>();
  let handle = 0;
  let now = 0;
  let pageVisible = true;
  let onViewport: ((inView: boolean) => void) | null = null;
  let onPage: ((visible: boolean) => void) | null = null;
  const environment: StageEnvironment = {
    requestFrame(callback) {
      frames.set(++handle, callback);
      return handle;
    },
    cancelFrame(id) {
      frames.delete(id);
    },
    watchViewport(_target, onChange) {
      onViewport = onChange;
      return () => {
        onViewport = null;
      };
    },
    watchPage(onChange) {
      onPage = onChange;
      return () => {
        onPage = null;
      };
    },
    pageVisible: () => pageVisible,
    viewportSize: () => ({ width: 1440, height: 900 }),
  };
  return {
    environment,
    /** 排着队等下一帧的有几个 */
    waiting: () => frames.size,
    /** 往前推 count 帧，每帧 1/60 秒 */
    run(count: number) {
      for (let index = 0; index < count; index += 1) {
        now += 1000 / 60;
        const callbacks = [...frames.values()];
        frames.clear();
        for (const callback of callbacks) callback(now);
      }
    },
    viewport(inView: boolean) {
      onViewport?.(inView);
    },
    page(visible: boolean) {
      pageVisible = visible;
      onPage?.(visible);
    },
    watching: () => onViewport !== null && onPage !== null,
  };
}

/** 把这一屏的静态帧放进假浏览器，接上动效 */
function mount() {
  const window = new Window({ width: 1440, height: 900 });
  window.document.body.innerHTML = screenHtml;
  const sticky = window.document.querySelector(
    '[data-scene-sticky]',
  ) as unknown as HTMLElement;
  const before = sticky.innerHTML;
  const fake = fakeEnvironment();
  const stage = mountStarMap(sticky, fake.environment);
  const $ = <T extends Element = Element>(selector: string) => [
    ...sticky.querySelectorAll<T>(selector),
  ];
  return { window, sticky, before, fake, stage, $ };
}

/** 页面结构的快照：属性排过序、内联样式拆开排过序，只看「长什么样」，不看属性的先后 */
function snapshot(root: Element): string {
  const lines: string[] = [];
  const walk = (node: Node, depth: number) => {
    const indent = '  '.repeat(depth);
    if (node.nodeType === node.TEXT_NODE) {
      const text = node.textContent?.trim();
      if (text) lines.push(`${indent}"${text}"`);
      return;
    }
    if (node.nodeType !== node.ELEMENT_NODE) return;
    const element = node as Element;
    const attributes = [...element.attributes]
      .map(({ name, value }) =>
        name === 'style'
          ? `style=${value
              .split(';')
              .map((part) => part.trim())
              .filter(Boolean)
              .sort()
              .join('; ')}`
          : name === 'class'
            ? `class=${value.split(/\s+/).sort().join(' ')}`
            : `${name}=${value}`,
      )
      .sort();
    lines.push(
      `${indent}<${element.tagName.toLowerCase()} ${attributes.join(' ')}>`,
    );
    for (const child of element.childNodes) walk(child, depth + 1);
  };
  walk(root, 0);
  return lines.join('\n');
}

const numbers = (value: string | null): number[] =>
  (value?.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

/** 读屏读得到的文字：跳过 aria-hidden 的部分 */
function spokenText(root: Element): string[] {
  const runs: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === node.TEXT_NODE) {
      const text = node.textContent?.trim();
      if (text) runs.push(text);
      return;
    }
    if (node.nodeType !== node.ELEMENT_NODE) return;
    if ((node as Element).getAttribute('aria-hidden') === 'true') return;
    for (const child of node.childNodes) walk(child);
  };
  walk(root);
  return runs;
}

describe('产品页：第 3 屏包在场景里', () => {
  it('一个场景 products-creators，外层 4.6 个屏高，里面是星图这一屏；第 1 屏没有动效，第 2 屏是 products-ads', () => {
    const scenes = [
      ...productsPage.matchAll(/<div[^>]*\sdata-scene="([^"]+)"[^>]*>/g),
    ];

    expect(scenes.map((match) => match[1])).toEqual([
      'products-ads',
      'products-creators',
    ]);
    expect(scenes[1]![0]).toContain(`--scene-length: ${STAR_MAP_SCENE_LENGTH}`);

    const position = (needle: string) => productsPage.indexOf(needle);
    const start = position('data-scene="products-creators"');
    expect(position('data-screen="page-products"')).toBeLessThan(start);
    expect(position('data-screen="page-products-ads"')).toBeLessThan(start);
    expect(position('data-screen="page-products-creators"')).toBeGreaterThan(
      start,
    );
    // 定动效还是静态帧的内联脚本排在这一屏前面
    expect(position(sceneBootScript)).toBeGreaterThan(-1);
    expect(position(sceneBootScript)).toBeLessThan(start);
  });

  it('品牌周围那圈亮也放进背景层（动效模式下铺满固定层），画布上原来那一层留着给静态帧', () => {
    const backdrop =
      /<div[^>]*class="backdrop[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/.exec(
        screenHtml,
      )?.[0] ?? '';

    expect(backdrop).toContain('aria-hidden="true"');
    expect(backdrop).toMatch(/class="glow-cover/);
    expect(screenHtml).toMatch(/<div class="glow[\s"]/);
  });

  it('场景模块在清单里，默认导出一个函数', async () => {
    const load = sceneLoaders.get('products-creators');

    expect(load).toBeDefined();
    expect(typeof (await load!()).default).toBe('function');
  });

  it('达人头像在产品页只出现在这一屏', () => {
    const start = productsPage.indexOf('data-screen="page-products-creators"');
    const avatars = [...productsPage.matchAll(/avatar_\w+/g)];

    expect(avatars.length).toBeGreaterThan(0);
    for (const match of avatars) expect(match.index).toBeGreaterThan(start);
    for (const creator of CREATORS) {
      expect(productsPage.slice(0, start)).not.toContain(
        creator.avatar.replace('.jpg', ''),
      );
    }
  });
});

describe('写到页面上的每一帧', () => {
  it('进度 0：只有品牌圆点和星空，星空暗一半、缩到 0.9', () => {
    const { sticky, $ } = mount();
    const sky = sticky.querySelector('[data-sky]')!;

    expect(sky.getAttribute('opacity')).toBe('0.5');
    expect(sky.getAttribute('transform')).toBe(
      'translate(720 574) scale(0.9) translate(-720 -574)',
    );
    for (const orbit of $('[data-orbit]')) {
      expect(orbit.getAttribute('stroke-dashoffset')).toBe('1');
      expect(orbit.getAttribute('pathLength')).toBe('1');
    }
    for (const selector of [
      '[data-minor-line]',
      '[data-minor-star]',
      '[data-link]',
    ]) {
      for (const element of $(selector)) {
        expect(element.getAttribute('opacity'), selector).toBe('0');
      }
    }
    for (const selector of [
      '[data-avatar]',
      '[data-label]',
      '[data-orbit-name]',
      '[data-hint]',
    ]) {
      for (const element of $<HTMLElement>(selector)) {
        expect(element.style.opacity, selector).toBe('0');
      }
    }
    const brand = sticky.querySelector('[data-brand-dot]')!;
    expect(brand.getAttribute('r')).toBe('34');
    expect(brand.getAttribute('opacity')).toBeNull();
  });

  it('进度 1：改过的地方都回到静态帧的样子', () => {
    const window = new Window();
    window.document.body.innerHTML = screenHtml;
    const still = window.document;
    const { stage, sticky, $ } = mount();

    stage.setProgress(1);

    // SVG 里的线、点、椭圆：属性一个不多、一个不少，值逐字一样
    const SHAPES = [
      '[data-sky-line]',
      '[data-sky-star]',
      '[data-orbit]',
      '[data-minor-line]',
      '[data-minor-star]',
      '[data-link]',
      '[data-brand-dot]',
    ];
    // 星空的小点被分到远近两层里，先后变了：按位置排好再一一对
    const byPlace = (elements: Element[]) =>
      elements.sort(
        (a, b) =>
          Number(a.getAttribute('cx')) - Number(b.getAttribute('cx')) ||
          Number(a.getAttribute('cy')) - Number(b.getAttribute('cy')),
      );
    for (const selector of SHAPES) {
      const sort =
        selector === '[data-sky-star]' ? byPlace : (list: Element[]) => list;
      const ours = sort($(selector));
      const theirs = sort([
        ...still.querySelectorAll(selector),
      ] as unknown as Element[]);
      expect(ours.length, selector).toBe(theirs.length);
      ours.forEach((element, index) => {
        const original = theirs[index]!;
        const names = (target: Element) =>
          [...target.attributes]
            .map((attribute) => attribute.name)
            .filter((name) => name !== 'class' && name !== 'style')
            .sort();
        expect(names(element), `${selector} ${index}`).toEqual(names(original));
        for (const name of names(original)) {
          expect(
            element.getAttribute(name),
            `${selector} ${index} ${name}`,
          ).toBe(original.getAttribute(name));
        }
      });
    }

    // 星空不缩放、不变暗；头像、账号名、轨道名字、右下角那句都在原位、全亮
    const sky = sticky.querySelector('[data-sky]')!;
    expect(sky.getAttribute('transform')).toBeNull();
    expect(sky.getAttribute('opacity')).toBeNull();
    for (const selector of [
      '[data-avatar]',
      '[data-label]',
      '[data-orbit-name]',
      '[data-hint]',
    ]) {
      for (const element of $<HTMLElement>(selector)) {
        expect(element.style.transform, selector).toBe('');
        expect(element.style.opacity, selector).toBe('');
      }
    }

    // 看得见的状态和静态帧一样
    $(`[${ANIMATED_STATUS_ATTRIBUTE}]`).forEach((status, index) => {
      const tag = status.querySelector('.status-tag')!;
      expect(tag.textContent?.trim()).toBe(CREATORS[index]!.statusLabel);
      expect(tag.classList.contains(CREATORS[index]!.status)).toBe(true);
    });
  });

  it('达人往里走时，看得见的状态和连线跟着换；往回滚原样倒回去', () => {
    const forward = mount();
    const statuses = () =>
      forward
        .$(`[${ANIMATED_STATUS_ATTRIBUTE}] .status-tag`)
        .map((tag) => tag.textContent?.trim());
    const dashes = () =>
      forward
        .$('[data-link]')
        .map((link) => link.getAttribute('stroke-dasharray'));

    forward.stage.setProgress(0.25);
    expect(statuses()).toEqual(['未知', '未知', '未知', '未知']);
    expect(dashes()).toEqual(['1.5 8', '1.5 8', '1.5 8', '1.5 8']);

    forward.stage.setProgress(0.62);
    expect(statuses()).toEqual(['已确认', '待确认', '待确认', '未知']);
    expect(dashes()).toEqual([null, '7 7', '7 7', '1.5 8']);

    forward.stage.setProgress(1);
    expect(statuses()).toEqual(['已确认', '已确认', '待确认', '未知']);

    // 从 1 滚回 0.35，和直接滚到 0.35 一模一样
    forward.stage.setProgress(0.35);
    const direct = mount();
    direct.stage.setProgress(0.35);
    expect(snapshot(forward.sticky)).toBe(snapshot(direct.sticky));
    expect(statuses()).toEqual(['未知', '未知', '未知', '未知']);

    // 滚回 0：和刚接上时一样
    forward.stage.setProgress(0);
    expect(snapshot(forward.sticky)).toBe(snapshot(mount().sticky));
  });

  it('读屏读到的始终是落定后的账号名和状态：跟着换的那份对读屏隐藏', () => {
    const { stage, $ } = mount();

    for (const progress of [0, 0.25, 0.5, 1]) {
      stage.setProgress(progress);
      $('[data-creator]').forEach((item, index) => {
        const creator = CREATORS[index]!;
        expect(spokenText(item), `${progress} ${creator.handle}`).toEqual([
          creator.handle,
          creator.progress,
          creator.statusLabel,
        ]);
        expect(
          item
            .querySelector(`[${ANIMATED_STATUS_ATTRIBUTE}]`)!
            .getAttribute('aria-hidden'),
        ).toBe('true');
        // 原来那份还在，只是看不见
        const original = item.querySelector('[data-status]')!;
        expect(original.classList.contains('visually-hidden')).toBe(true);
      });
    }
  });

  it('动效里才有的东西：头像外的小圈四个、沿线回来的小点一个，排在品牌圆点下面；星空分远近两层', () => {
    const { sticky } = mount();
    const svg = sticky.querySelector('svg')!;
    const children = [...svg.children];
    const brand = children.findIndex((element) =>
      element.hasAttribute('data-brand-dot'),
    );
    const extras = children.slice(brand - 5, brand);

    expect(brand).toBe(children.length - 1);
    expect(
      extras.every((element) => element.tagName.toLowerCase() === 'circle'),
    ).toBe(true);
    expect(
      extras.every((element) => !element.hasAttribute('data-minor-star')),
    ).toBe(true);
    expect(extras.map((element) => element.getAttribute('opacity'))).toEqual([
      '0',
      '0',
      '0',
      '0',
      '0',
    ]);

    const layers = [...sticky.querySelector('[data-sky]')!.children];
    expect(layers.map((layer) => layer.tagName.toLowerCase())).toEqual([
      'g',
      'g',
    ]);
    const small = SKY_STARS.filter(([, , r]) => r <= 0.8).length;
    expect(layers[0]!.querySelectorAll('circle')).toHaveLength(small);
    expect(layers[0]!.querySelectorAll('path')).toHaveLength(0);
    expect(layers[1]!.querySelectorAll('path')).toHaveLength(10);
    expect(layers[1]!.querySelectorAll('circle')).toHaveLength(
      SKY_STARS.length - small,
    );
  });

  it('约一半的星空小点在闪：周期和起点照小样', () => {
    const { $ } = mount();
    const twinkling = $<SVGElement>(`.${TWINKLE_CLASS}`);

    expect(twinkling).toHaveLength(SKY_TWINKLE.length);
    const stars = $('[data-sky-star]');
    for (const [index, period, delay] of SKY_TWINKLE) {
      // 星空的小点被分到远近两层里，先后变了：按位置找
      const [x, y] = SKY_STARS[index]!;
      const star = stars.find(
        (element) =>
          Number(element.getAttribute('cx')) === x &&
          Number(element.getAttribute('cy')) === y,
      ) as unknown as SVGElement;
      expect(star.classList.contains(TWINKLE_CLASS)).toBe(true);
      expect(star.style.getPropertyValue('--twinkle-period')).toBe(
        `${period}s`,
      );
      expect(star.style.getPropertyValue('--twinkle-delay')).toBe(`${delay}s`);
    }
  });

  it('轨道上没写名字的小点不带数字或文字', () => {
    const { stage, sticky } = mount();
    stage.setProgress(0.7);
    const svg = sticky.querySelector('svg')!;

    expect(svg.textContent?.trim()).toBe('');
    expect(svg.querySelectorAll('text, title, desc')).toHaveLength(0);
  });
});

describe('一直在动的那部分', () => {
  it('只在这一屏在视口里、页面可见时跑；离开视口或页面藏起来就停', () => {
    const { fake, sticky } = mount();

    expect(fake.waiting()).toBe(0);
    expect(sticky.hasAttribute(STAR_MAP_LIVE_ATTRIBUTE)).toBe(false);

    fake.viewport(true);
    expect(fake.waiting()).toBe(1);
    expect(sticky.hasAttribute(STAR_MAP_LIVE_ATTRIBUTE)).toBe(true);
    fake.run(3);
    expect(fake.waiting()).toBe(1);

    fake.page(false);
    expect(fake.waiting()).toBe(0);
    expect(sticky.hasAttribute(STAR_MAP_LIVE_ATTRIBUTE)).toBe(false);

    fake.page(true);
    expect(fake.waiting()).toBe(1);

    fake.viewport(false);
    expect(fake.waiting()).toBe(0);
    expect(sticky.hasAttribute(STAR_MAP_LIVE_ATTRIBUTE)).toBe(false);
  });

  it('跑起来以后：小星沿轨道转，达人轻轻摆；停下来的时候画面不动', () => {
    const { fake, stage, $ } = mount();
    stage.setProgress(1);
    const positions = () =>
      $('[data-minor-star]').map((star) => star.getAttribute('cx'));
    const avatars = () =>
      $<HTMLElement>('[data-avatar]').map((avatar) => avatar.style.transform);
    const start = positions();

    fake.run(120);
    expect(positions()).toEqual(start);

    fake.viewport(true);
    fake.run(120);
    expect(positions()).not.toEqual(start);
    expect(avatars().some((transform) => transform !== '')).toBe(true);

    const paused = positions();
    fake.viewport(false);
    fake.run(120);
    expect(positions()).toEqual(paused);
  });

  it('鼠标移动时轨道面跟着偏，最多 2 度；触屏不算；移出去慢慢回正', () => {
    const { fake, sticky, window, $ } = mount();
    const tilt = () =>
      numbers($('[data-orbit]')[0]!.getAttribute('transform'))[0];
    const move = (pointerType: string, x: number, y: number) =>
      sticky.dispatchEvent(
        new window.PointerEvent('pointermove', {
          pointerType,
          clientX: x,
          clientY: y,
        }) as unknown as Event,
      );

    fake.viewport(true);
    fake.run(2);
    expect(tilt()).toBe(-8);

    move('touch', 1440, 900);
    fake.run(300);
    expect(tilt()).toBe(-8);

    move('mouse', 1440, 900);
    fake.run(30);
    expect(tilt()).toBeGreaterThan(-8);
    expect(tilt()).toBeLessThan(-6);
    fake.run(600);
    expect(tilt()).toBeCloseTo(-6, 2);

    sticky.dispatchEvent(new window.Event('pointerleave') as unknown as Event);
    fake.run(600);
    expect(tilt()).toBeCloseTo(-8, 2);
  });
});

describe('退回静态帧', () => {
  it('停掉、拿掉加的东西，改过的属性、样式、类名一律放回原样', () => {
    const { fake, stage, sticky, before } = mount();
    fake.viewport(true);
    stage.setProgress(0.5);
    fake.run(60);

    stage.destroy();

    expect(sticky.innerHTML).toBe(before);
    expect(fake.waiting()).toBe(0);
    expect(fake.watching()).toBe(false);
    expect(sticky.hasAttribute(STAR_MAP_LIVE_ATTRIBUTE)).toBe(false);
  });

  it('场景模块：按进度画，收尾时原样放回', () => {
    const window = new Window({ width: 1440, height: 900 });
    window.document.body.innerHTML = screenHtml;
    const sticky = window.document.querySelector(
      '[data-scene-sticky]',
    ) as unknown as HTMLElement;
    const before = sticky.innerHTML;
    const renders: ((progress: number) => void)[] = [];

    const cleanup = scene({
      sticky,
      gsap: {} as Gsap,
      timeline: {} as SceneTimeline,
      onProgress: (render) => {
        renders.push(render);
        render(0);
      },
    });
    expect(renders).toHaveLength(1);
    renders[0]!(0.62);
    expect(
      [
        ...sticky.querySelectorAll(
          `[${ANIMATED_STATUS_ATTRIBUTE}] .status-tag`,
        ),
      ].map((tag) => tag.textContent?.trim()),
    ).toEqual(['已确认', '待确认', '待确认', '未知']);

    expect(typeof cleanup).toBe('function');
    (cleanup as () => void)();
    expect(sticky.innerHTML).toBe(before);
    void window.happyDOM.abort();
  });

  it('小星的空心、实心和静态帧一样（最外圈空心）', () => {
    const { stage, $ } = mount();
    stage.setProgress(0.8);
    $('[data-minor-star]').forEach((star, index) => {
      const hollow = MINOR_STARS[index]!.hollow;
      expect(
        star.hasAttribute(hollow ? 'stroke-opacity' : 'fill-opacity'),
      ).toBe(true);
      expect(
        star.hasAttribute(hollow ? 'fill-opacity' : 'stroke-opacity'),
      ).toBe(false);
    });
  });
});

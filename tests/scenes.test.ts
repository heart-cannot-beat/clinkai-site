import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';
import { beforeAll, describe, expect, it } from 'vitest';
import IndexPage from '../src/pages/index.astro';
import PartsPage from '../src/pages/parts.astro';
import ScenePage from '../src/pages/parts/scene.astro';
import Scene from '../src/scenes/Scene.astro';
import { sceneBootScript } from '../src/scenes/boot';
import { isClockScene } from '../src/scenes/define';
import {
  collectScenes,
  sceneLoaders,
  sceneNameFromPath,
} from '../src/scenes/registry';
import { SCENE_SELECTOR, scrollBinding } from '../src/scenes/runtime';

// 滚动场景的骨架（M-01）：外壳渲染出来的结构、场景模块的清单、示例页，
// 以及两条写在 CLAUDE.md 里的规则：GSAP 只按需加载；固定靠 sticky，不用 ScrollTrigger 的 pin。
// 降级规则在 src/scenes/mode.test.ts，运行时在 src/scenes/runtime.test.ts。

let container: AstroContainer;

beforeAll(async () => {
  container = await AstroContainer.create();
});

describe('场景外壳', () => {
  const render = (props: {
    name: string;
    length: number;
    clock?: boolean;
    scrub?: number;
  }) =>
    container.renderToString(Scene, {
      props,
      slots: { default: '<p>这一屏的内容</p>' },
    });

  it('外层记着场景名和屏高数，里面是固定层，内容放在固定层里', async () => {
    const html = await render({ name: 'demo', length: 3 });

    expect(html).toMatch(
      /<div[^>]*\bdata-scene="demo"[^>]*>\s*<div[^>]*\bdata-scene-sticky\b[^>]*>\s*<p>这一屏的内容<\/p>\s*<\/div>\s*<\/div>/,
    );
    expect(html).toMatch(
      /<div[^>]*data-scene="demo"[^>]*style="--scene-length: 3"/,
    );
  });

  it('前面带着定动效还是静态帧的内联脚本，排在这一屏之前', async () => {
    const html = await render({ name: 'demo', length: 3 });
    const script = html.indexOf(sceneBootScript);

    expect(script).toBeGreaterThan(-1);
    expect(script).toBeLessThan(html.indexOf('data-scene="demo"'));
  });

  it('默认就是静态帧：渲染出来的 HTML 不带动效的标记，要等脚本来定', async () => {
    const html = await render({ name: 'demo', length: 3 });

    expect(html).not.toMatch(/<[a-z][^>]*\sdata-scene-mode=/);
    expect(html).not.toMatch(/<[a-z][^>]*\sdata-scene-ready/);
  });

  it('没有对应的 .scene.ts：构建时就报错', async () => {
    await expect(render({ name: 'ghost', length: 3 })).rejects.toThrow(
      'ghost.scene.ts',
    );
  });

  it.each([1, 0, Number.NaN])('length 是 %s：构建时就报错', async (length) => {
    await expect(render({ name: 'demo', length })).rejects.toThrow('length');
  });

  it('按时间自己播的屏不需要滚动的余地：length 可以是 1，不能小于 1（#56）', async () => {
    const html = await render({ name: 'products-ads', length: 1, clock: true });
    expect(html).toMatch(
      /<div[^>]*data-scene="products-ads"[^>]*data-scene-clock[^>]*style="--scene-length: 1"/,
    );
    for (const length of [0.5, 0, Number.NaN]) {
      await expect(
        render({ name: 'products-ads', length, clock: true }),
      ).rejects.toThrow('length');
    }
  });

  it('scrub（F-02，#114）：桌面上慢几秒追上滚动，记在外层上；不写就不记', async () => {
    expect(await render({ name: 'demo', length: 3, scrub: 0.5 })).toMatch(
      /<div[^>]*data-scene="demo"[^>]*data-scene-scrub="0.5"/,
    );
    expect(await render({ name: 'demo', length: 3 })).not.toContain(
      'data-scene-scrub',
    );
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    'scrub 是 %s：构建时就报错',
    async (scrub) => {
      await expect(render({ name: 'demo', length: 3, scrub })).rejects.toThrow(
        'scrub',
      );
    },
  );

  it('按时间自己播的屏不绑滚动，写了 scrub 构建时就报错', async () => {
    await expect(
      render({ name: 'products-ads', length: 1, clock: true, scrub: 0.5 }),
    ).rejects.toThrow('scrub');
  });
});

describe('场景模块的清单', () => {
  it('按文件名登记', () => {
    expect(sceneNameFromPath('../home/01-hero.scene.ts')).toBe('01-hero');
    expect(sceneNameFromPath('./demo.scene.ts')).toBe('demo');
  });

  it('示例场景在清单里', () => {
    expect(sceneLoaders.has('demo')).toBe(true);
  });

  it('清单里每个模块的默认导出是绑滚动的函数（defineScene），或者按时间播的场景（defineClockScene）', async () => {
    for (const [name, load] of sceneLoaders) {
      const definition = (await load()).default;
      if (typeof definition === 'function') continue;
      expect(definition, name).toMatchObject({ kind: 'clock' });
      expect(typeof definition.build, name).toBe('function');
    }
  });

  it('按时间播的场景：首页的版本墙，产品页的第 2、3 屏', async () => {
    const clocks: string[] = [];
    for (const [name, load] of sceneLoaders) {
      if (isClockScene((await load()).default)) clocks.push(name);
    }
    expect(clocks.sort()).toEqual([
      '02-wall-renew',
      'products-ads',
      'products-creators-deck',
    ]);
  });

  it('两个文件重名时报错，不悄悄用其中一个', () => {
    const load = async () => ({ default: () => {} });

    expect(() =>
      collectScenes({
        '../home/wall.scene.ts': load,
        '../scenes/wall.scene.ts': load,
      }),
    ).toThrow('wall');
  });
});

describe('示例页', () => {
  let page = '';

  beforeAll(async () => {
    page = await container.renderToString(ScenePage);
  });

  it('不让搜索引擎收录', () => {
    expect(page).toContain('<meta name="robots" content="noindex, nofollow">');
  });

  it('一个场景，里面是首页同一套 1440×900 的画布', () => {
    expect(page.match(/\sdata-scene="/g)).toHaveLength(1);
    expect(page).toMatch(
      /data-scene="demo"[\s\S]*data-scene-sticky[\s\S]*data-screen="scene-demo"/,
    );
  });

  it('HTML 里写的是静态帧（结束时的样子），没有脚本也能看', () => {
    expect(page).toMatch(/<p[^>]*data-demo-progress[^>]*>1\.00<\/p>/);
    expect(page.match(/data-demo-step/g)).toHaveLength(3);
  });

  it('静态帧下画布按页面宽度缩放，比例在 <head> 里算', () => {
    const head = page.slice(0, page.indexOf('</head>'));

    expect(head).toMatch(/<script>[\s\S]*--home-scale[\s\S]*<\/script>/);
  });

  it('部件陈列页有到示例页的链接', async () => {
    const parts = await container.renderToString(PartsPage);

    expect(parts).toContain('href="/parts/scene/"');
  });
});

describe('首页', () => {
  let home = '';

  beforeAll(async () => {
    home = await container.renderToString(IndexPage);
  });

  it('首屏接入了场景 01-hero（M-02），外层 7.2 个屏高（小样是 720vh）；手机上一屏就是一个屏高（P-02b）', () => {
    expect(home).toMatch(
      /data-scene="01-hero"[^>]*style="--scene-length: 7\.2; --phone-screen: 100svh"[\s\S]*data-scene-sticky[\s\S]*data-screen="01-hero"/,
    );
    expect(home).toContain(sceneBootScript);
  });

  it('版本墙接入了场景 02-wall-renew（W-01），外层 1.5 个屏高，按时间自己播', () => {
    expect(home).toMatch(
      /data-scene="02-wall-renew" data-scene-clock(?: data-scene-phone="[a-z]+")? style="--scene-length: 1\.5"[\s\S]*data-scene-sticky[\s\S]*data-screen="02-wall-renew"/,
    );
    expect(home).toContain(sceneBootScript);
  });

  it('版本墙的场景在 #work 锚点里面（原来「作品」的落点，页头 12-02 拿掉了「作品」，锚点留着）', () => {
    const anchor = home.indexOf('id="work"');

    expect(anchor).toBeGreaterThan(-1);
    expect(anchor).toBeLessThan(home.indexOf('data-scene="02-wall-renew"'));
  });

  it('只有版本墙按时间播，别的屏还是绑滚动进度', () => {
    expect(
      [...home.matchAll(/data-scene="([^"]+)" data-scene-clock/g)].map(
        (m) => m[1],
      ),
    ).toEqual(['02-wall-renew']);
  });

  it('第 4 屏接入了场景 04-creators（M-05），外层 4 个屏高', () => {
    expect(home).toMatch(
      /data-scene="04-creators"[^>]*style="--scene-length: 4"[\s\S]*data-scene-sticky[\s\S]*data-screen="04-creators"/,
    );
    expect(home).toContain(sceneBootScript);
  });

  it('第 6 屏接入了场景 06-ending（M-06），外层 2.5 个屏高；第 5 屏 #76 拿掉了，页面上没有它的场景', () => {
    expect(home).not.toContain('05-layers');
    expect(home).toMatch(
      /data-scene="06-ending"[^>]*style="--scene-length: 2.5"[\s\S]*data-scene-sticky[\s\S]*data-screen="06-ending"/,
    );
  });

  it('第 6 屏的场景是页面上最后一样东西：滚到页面最底时进度正好走到 1', () => {
    const main = home.slice(home.indexOf('<main'), home.indexOf('</main>'));
    const ending = main.lastIndexOf('data-scene="');

    expect(main.slice(ending)).toMatch(/^data-scene="06-ending"/);
    // </main> 后面只有手机上整页一个的角落部件（P-02）：固定在屏幕角落，菜单关着时藏着，不占页面的高
    const after = home.slice(home.indexOf('</main>'));
    const corners = after.indexOf('<div class="phone-corners"');
    expect(corners).toBeGreaterThan(-1);
    expect(after.slice(0, corners)).not.toMatch(/<(?:footer|section|div)\b/);
    expect(after.match(/<(?:footer|section)\b/g)).toBeNull();
  });

  it('渲染出来的 HTML 是静态帧：不带动效的标记，要等脚本来定', () => {
    expect(home).not.toMatch(/<[a-z][^>]*\sdata-scene-mode=/);
    expect(home).not.toMatch(/<[a-z][^>]*\sdata-scene-ready/);
  });

  it('进度跟不跟手（F-02，#114）：04 达人、06 结尾桌面慢 0.5 秒追上、手机跟手；首屏两边都跟手', () => {
    const document = new Window().document;
    document.body.innerHTML = home;
    const scrubs = (layout: 'desktop' | 'phone') =>
      Object.fromEntries(
        [...document.querySelectorAll(SCENE_SELECTOR)]
          .filter((scene) => !scene.hasAttribute('data-scene-clock'))
          .map((scene) => [
            scene.getAttribute('data-scene'),
            scrollBinding(scene as unknown as HTMLElement, layout).scrub,
          ]),
      );

    expect(scrubs('desktop')).toEqual({
      '01-hero': true,
      '04-creators': 0.5,
      '06-ending': 0.5,
    });
    expect(scrubs('phone')).toEqual({
      '01-hero': true,
      '04-creators': true,
      '06-ending': true,
    });
  });
});

describe('规则', () => {
  const sources = Object.entries(
    import.meta.glob<string>('../src/**/*.{astro,ts}', {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  ).filter(([path]) => !path.endsWith('.test.ts'));

  const GSAP_FILE = '../src/scenes/gsap.ts';
  // 场景模块本身只在动效模式下才加载，里面可以再引 GSAP 的其他插件
  const isSceneModule = (path: string) => path.endsWith('.scene.ts');

  it('src/ 里有文件可查', () => {
    expect(sources.length).toBeGreaterThan(30);
    expect(sources.map(([path]) => path)).toContain(GSAP_FILE);
  });

  it('只有 src/scenes/gsap.ts 直接引 GSAP，别处只引类型', () => {
    for (const [path, text] of sources) {
      if (path === GSAP_FILE || isSceneModule(path)) continue;

      const imports = [
        ...text.matchAll(
          /\bimport\b([^;'"]*)from\s*['"]gsap(?:\/[^'"]*)?['"]/g,
        ),
      ];
      for (const [statement, names] of imports) {
        expect(names, `${path}：${statement}`).toMatch(/^\s+type\s/);
      }
      // 不带 from 的写法：import 'gsap' 和 import('gsap')
      expect(text, path).not.toMatch(/\bimport\s*\(?\s*['"]gsap(?:\/|['"])/);
    }
  });

  it('gsap.ts 只用 import() 按需加载，没有哪个文件静态引它', () => {
    for (const [path, text] of sources) {
      expect(text, path).not.toMatch(/from\s*['"][^'"]*\/gsap(?:\.ts)?['"]/);
    }
    const start = sources.find(([path]) => path === '../src/scenes/start.ts');

    expect(start?.[1]).toMatch(/import\(\s*['"]\.\/gsap['"]\s*\)/);
  });

  it('固定靠 sticky：代码里不出现 ScrollTrigger 的 pin 选项', () => {
    for (const [path, text] of sources) {
      expect(text, path).not.toMatch(
        /\b(?:pin|pinSpacing|pinType|pinReparent|pinnedContainer|anticipatePin)\s*:/,
      );
    }
  });
});

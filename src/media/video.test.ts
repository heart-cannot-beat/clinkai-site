import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';
import { describe, expect, it, vi } from 'vitest';
import { SCENE_MODE_ATTRIBUTE } from '../scenes/mode';
import { SCENE_SELECTOR as RUNTIME_SCENE_SELECTOR } from '../scenes/runtime';
import ExampleVideo from './ExampleVideo.astro';
import {
  canPlay,
  createPlayback,
  heldByScene,
  SCENE_CUE_ATTRIBUTE,
  SCENE_ONLY_ATTRIBUTE,
  SCENE_SELECTOR,
  visibleEnough,
} from './video';

// 站点上的每条示例视频（12-02 起三条：creator-pebble、creator-zhuhong、creator-dew，#78），读成 base64
const videoFiles = import.meta.glob<string>('../assets/video/*', {
  query: '?inline',
  import: 'default',
  eager: true,
});
const VIDEO_NAMES = [
  ...new Set(
    Object.keys(videoFiles).map((path) =>
      path.replace('../assets/video/', '').replace(/\.(mp4|webm)$/, ''),
    ),
  ),
].sort();
const videoFile = (name: string, ext: 'mp4' | 'webm') =>
  videoFiles[`../assets/video/${name}.${ext}`]!;

// 文件内容读成「每个字节一个字符」的字符串，方便按字节找容器里的标记
function bytes(dataUrl: string): string {
  return atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
}

/** MP4：每条轨道的 hdlr 盒子里写着轨道类型，vide 是画面，soun 是声音 */
function mp4Handlers(file: string): string[] {
  const handlers: string[] = [];
  // 盒子结构：长度(4) 'hdlr'(4) 版本和标志(4) pre_defined(4) 轨道类型(4)
  for (
    let at = file.indexOf('hdlr');
    at >= 0;
    at = file.indexOf('hdlr', at + 1)
  ) {
    handlers.push(file.slice(at + 12, at + 16));
  }
  return handlers;
}

/** WebM：第一个 Cluster 之前是文件头，每条轨道写着 TrackType（1 画面，2 声音）和编码 */
function webmTracks(file: string): { types: number[]; codecs: string[] } {
  const header = file.slice(0, file.indexOf('\x1F\x43\xB6\x75'));
  return {
    // TrackType 的 ID 是 0x83，长度 1 个字节（0x81）
    types: [...header.matchAll(/\x83\x81([\s\S])/g)].map((match) =>
      match[1]!.charCodeAt(0),
    ),
    codecs: [...header.matchAll(/[AVS]_[A-Z0-9/]+/g)].map((match) => match[0]),
  };
}

describe('示例视频的文件：只有画面，没有声轨', () => {
  it('三条视频，每条都有 webm 和 mp4', () => {
    expect(VIDEO_NAMES).toEqual([
      'creator-dew',
      'creator-pebble',
      'creator-zhuhong',
    ]);
    for (const name of VIDEO_NAMES) {
      expect(videoFile(name, 'mp4'), name).toBeDefined();
      expect(videoFile(name, 'webm'), name).toBeDefined();
    }
  });

  it.each(VIDEO_NAMES)('%s.mp4：有一条画面轨道，没有声音轨道', (name) => {
    const handlers = mp4Handlers(bytes(videoFile(name, 'mp4')));

    expect(handlers).toContain('vide');
    expect(handlers).not.toContain('soun');
  });

  it.each(VIDEO_NAMES)(
    '%s.mp4：索引在数据前面，下载到一点就能开始播',
    (name) => {
      const file = bytes(videoFile(name, 'mp4'));

      expect(file.indexOf('moov')).toBeGreaterThan(0);
      expect(file.indexOf('moov')).toBeLessThan(file.indexOf('mdat'));
    },
  );

  it.each(VIDEO_NAMES)('%s.webm：只有一条 VP9 画面轨道', (name) => {
    expect(webmTracks(bytes(videoFile(name, 'webm')))).toEqual({
      types: [1],
      codecs: ['V_VP9'],
    });
  });
});

describe('ExampleVideo 组件', () => {
  const props = {
    name: 'creator-pebble',
    poster: 'ugc_pebble.jpg',
    posterAlt: '示例达人视频的封面',
    label: '示例达人视频，8 秒，无声',
    width: 434,
    height: 760,
  };

  async function render(): Promise<string> {
    const container = await AstroContainer.create();
    return container.renderToString(ExampleVideo, { props });
  }

  it('webm 在前、mp4 在后，两个都带', async () => {
    const html = await render();
    const sources = [
      ...html.matchAll(/<source src="([^"]+)" type="(video\/[\w]+)"/g),
    ].map((match) => match[2]);

    expect(sources).toEqual(['video/webm', 'video/mp4']);
    expect(html).toMatch(/<source src="[^"]*creator-pebble[^"]*\.webm"/);
    expect(html).toMatch(/<source src="[^"]*creator-pebble[^"]*\.mp4"/);
  });

  it('永远静音、不显示控制条、进入视口才加载', async () => {
    const video = /<video [^>]*>/.exec(await render())?.[0] ?? '';

    expect(video).toMatch(/ muted[ >]/);
    expect(video).toMatch(/ playsinline[ >]/);
    expect(video).toContain('preload="none"');
    expect(video).toContain(`aria-label="${props.label}"`);
    expect(video).not.toMatch(/ (controls|autoplay)[ >=]/);
  });

  it('下面垫着封面图：走图片管线，延迟加载', async () => {
    const html = await render();
    const poster = html.slice(0, html.indexOf('<video'));

    expect(poster).toContain('<source type="image/avif"');
    expect(poster).toContain(`alt="${props.posterAlt}"`);
    expect(poster).toContain('loading="lazy"');
    expect(poster).toContain('class="example-video-fill"');
  });

  it('默认进了视口就播：组件里的脚本管它', async () => {
    const video = /<video [^>]*>/.exec(await render())?.[0] ?? '';

    expect(video).toMatch(/ data-example-video[ >=]/);
    expect(video).not.toContain(SCENE_ONLY_ATTRIBUTE);
    expect(video).not.toContain('data-scene-video');
  });

  // #78：第 4 屏两侧那两格、产品页第 3 屏 @meili.mornings 的带货作品
  const quiet = {
    name: 'creator-dew',
    poster: 'ugc_dew_video.jpg',
    width: 300,
    height: 533,
    decorative: true,
  } as const;

  async function renderWith(
    extra: Record<string, unknown> = {},
  ): Promise<string> {
    const container = await AstroContainer.create();
    return container.renderToString(ExampleVideo, {
      props: { ...quiet, ...extra },
    });
  }

  it('装饰用的（decorative）：封面图 alt 留空，视频不带说明；照样静音、不显示控制条、webm 在前', async () => {
    const html = await renderWith();
    const video = /<video [^>]*>/.exec(html)?.[0] ?? '';
    const poster = html.slice(0, html.indexOf('<video'));

    expect(poster).toMatch(/<img [^>]*\salt(?:=""|[\s>])/);
    expect(video).not.toContain('aria-label');
    expect(video).toMatch(/ muted[ >]/);
    expect(video).toContain('preload="none"');
    expect(video).not.toMatch(/ (controls|autoplay)[ >=]/);
    expect(
      [...html.matchAll(/<source src="[^"]*" type="(video\/\w+)"/g)].map(
        (match) => match[1],
      ),
    ).toEqual(['video/webm', 'video/mp4']);
  });

  it('play="on-cue"：组件里的脚本照样管它，但只在场景说播的时候播', async () => {
    const video = /<video [^>]*>/.exec(
      await renderWith({ play: 'on-cue' }),
    )?.[0];

    expect(video).toMatch(/ data-example-video[ >=]/);
    expect(video).toMatch(new RegExp(` ${SCENE_ONLY_ATTRIBUTE}[ >=]`));
  });

  it('play="by-scene"：组件里的脚本不管它（没有 data-example-video），场景模块找 data-scene-video', async () => {
    const video =
      /<video [^>]*>/.exec(await renderWith({ play: 'by-scene' }))?.[0] ?? '';

    expect(video).not.toContain('data-example-video');
    expect(video).not.toContain(SCENE_ONLY_ATTRIBUTE);
    expect(video).toMatch(/ data-scene-video[ >=]/);
    expect(video).toContain('preload="none"');
  });
});

describe('什么时候播', () => {
  it('没开减少动态效果时就播，手机上也播（P-02，motion.md「04 达人」退路第 2 条）；开了只显示封面图', () => {
    expect(canPlay({ reducedMotion: false, phone: false })).toBe(true);
    expect(canPlay({ reducedMotion: true, phone: false })).toBe(false);
    expect(canPlay({ reducedMotion: false, phone: true })).toBe(true);
    expect(canPlay({ reducedMotion: true, phone: true })).toBe(false);
  });

  it('场景让它等着的时候也不播', () => {
    expect(canPlay({ reducedMotion: false, phone: false, held: true })).toBe(
      false,
    );
    expect(canPlay({ reducedMotion: false, phone: false, held: false })).toBe(
      true,
    );
  });

  it('露出一半才算看得见：露出不到一半时 isIntersecting 也是 true，不算', () => {
    expect(
      visibleEnough({ isIntersecting: true, intersectionRatio: 0.5 }),
    ).toBe(true);
    expect(
      visibleEnough({ isIntersecting: true, intersectionRatio: 0.49 }),
    ).toBe(false);
    expect(visibleEnough({ isIntersecting: false, intersectionRatio: 0 })).toBe(
      false,
    );
  });
});

describe('放在滚动场景里的视频', () => {
  function page(mode: string | null, inScene: boolean) {
    const document = new Window().document as unknown as Document;
    if (mode) document.documentElement.setAttribute(SCENE_MODE_ATTRIBUTE, mode);
    document.body.innerHTML = inScene
      ? '<div data-scene="04-creators"><div data-scene-sticky><video></video></div></div>'
      : '<video></video>';
    return {
      root: document.documentElement,
      video: document.querySelector('video')!,
    };
  }

  it('找场景用的选择器和运行时的是同一个', () => {
    expect(SCENE_SELECTOR).toBe(RUNTIME_SCENE_SELECTOR);
  });

  it('动效模式下，场景说播之前一直等着（GSAP 还没下载完的时候也是）', () => {
    const { root, video } = page('motion', true);

    expect(heldByScene(video, root)).toBe(true);
    video.setAttribute(SCENE_CUE_ATTRIBUTE, '');
    expect(heldByScene(video, root)).toBe(false);
  });

  it('静态帧、没有脚本定模式、不在场景里：照旧进入视口就播', () => {
    for (const [mode, inScene] of [
      ['static', true],
      [null, true],
      ['motion', false],
    ] as const) {
      const { root, video } = page(mode, inScene);
      expect(heldByScene(video, root), `${mode} ${inScene}`).toBe(false);
    }
  });

  it('只在场景说播的时候播的（#78 第 4 屏两侧那两格）：只有动效模式下、场景说播了才播；静态帧里一直是封面图', () => {
    for (const mode of ['static', null, 'motion'] as const) {
      const { root, video } = page(mode, true);
      video.setAttribute(SCENE_ONLY_ATTRIBUTE, '');
      expect(heldByScene(video, root), `${mode}，没说播`).toBe(true);
      video.setAttribute(SCENE_CUE_ATTRIBUTE, '');
      expect(heldByScene(video, root), `${mode}，说播了`).toBe(
        mode !== 'motion',
      );
    }
  });
});

describe('一条视频的播放', () => {
  function fakeVideo() {
    const calls: string[] = [];
    // 每次 play() 返回的那个 Promise 的 reject，按调用的顺序
    const rejects: ((error: unknown) => void)[] = [];
    const video = {
      currentTime: 3,
      dataset: {} as DOMStringMap,
      play: vi.fn(() => {
        calls.push(`play@${video.currentTime}`);
        return new Promise<void>((_, no) => {
          rejects.push(no);
        });
      }),
      pause: vi.fn(() => {
        calls.push('pause');
      }),
    };
    /** 第几次（从 0 数）play() 失败 */
    const fail = (index: number, error: unknown) => rejects[index]!(error);
    return { video, calls, fail };
  }

  it('进入视口、又能播：从头播；开始放了才不透明', () => {
    const { video, calls } = fakeVideo();
    const playback = createPlayback(video);

    playback.setVisible(true);
    playback.sync(true);
    expect(calls).toEqual(['play@0']);
    expect(video.dataset.playing).toBeUndefined();
    playback.onPlaying();
    expect(video.dataset.playing).toBe('');

    playback.sync(true);
    expect(calls).toEqual(['play@0']);
  });

  it('只是离开视口：暂停在当前画面；回来时从头播', () => {
    const { video, calls } = fakeVideo();
    const playback = createPlayback(video);
    playback.setVisible(true);
    playback.sync(true);
    playback.onPlaying();

    playback.setVisible(false);
    playback.sync(true);
    expect(calls).toEqual(['play@0', 'pause']);
    expect(video.dataset.playing).toBe('');

    video.currentTime = 5;
    playback.setVisible(true);
    playback.sync(true);
    expect(calls).toEqual(['play@0', 'pause', 'play@0']);
  });

  it('不能播了（场景收回、减少动态效果、手机）：停下，回到封面图；看不见的时候也一样', () => {
    const { video, calls } = fakeVideo();
    const playback = createPlayback(video);
    playback.setVisible(true);
    playback.sync(true);
    playback.onPlaying();

    playback.sync(false);
    expect(calls).toEqual(['play@0', 'pause']);
    expect(video.dataset.playing).toBeUndefined();

    playback.setVisible(false);
    video.dataset.playing = '';
    playback.sync(false);
    expect(video.dataset.playing).toBeUndefined();
  });

  it('浏览器不让播：留在封面图', async () => {
    const { video, fail } = fakeVideo();
    const playback = createPlayback(video);
    playback.setVisible(true);
    playback.sync(true);

    fail(0, new Error('NotAllowedError'));
    await Promise.resolve();
    await Promise.resolve();
    playback.onPlaying();
    expect(video.dataset.playing).toBeUndefined();
  });

  it('来回滚过 0.75：上一次 play() 迟到的失败，不会把这一次停掉', async () => {
    const { video, calls, fail } = fakeVideo();
    const playback = createPlayback(video);
    playback.setVisible(true);
    playback.sync(true);
    playback.sync(false);
    playback.sync(true);

    fail(0, new Error('AbortError'));
    await Promise.resolve();
    await Promise.resolve();
    playback.onPlaying();
    expect(calls).toEqual(['play@0', 'pause', 'play@0']);
    expect(video.dataset.playing).toBe('');
  });
});

import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';
import { beforeAll, describe, expect, it } from 'vitest';
import { ADS_RING_PHONE_LABEL } from '../src/data/products';
import { RENEW_STILL_LABEL } from '../src/data/wall';
import CreatorsScreen from '../src/home/CreatorsScreen.astro';
import EndingScreen from '../src/home/EndingScreen.astro';
import HeroScreen from '../src/home/HeroScreen.astro';
import WallRenewScreen from '../src/home/WallRenewScreen.astro';
import { exampleImageFiles } from '../src/media/catalog';
import { preparePicture } from '../src/media/picture';
import ProductsAdsScreen from '../src/products/ProductsAdsScreen.astro';
import ProductsCreatorsScreen from '../src/products/ProductsCreatorsScreen.astro';
import { phoneView } from './phone-helpers';

// 首页四屏和产品页第 2、3 屏的手机那一份（P-02）：照 design/screens-mobile/ 对应的那一帧。
// 读得到的文字、无障碍说明、用到的图片和视频和那一帧对照；位置靠截图对比（tests/visual/phone.spec.ts）。
// 圆点和菜单按钮手机上整页一个，不在每一屏里，对照时从那一帧里拿掉。
// 首屏和产品页第 2 屏有几样两边共用（首屏整个是同一份，第 2 屏的页头、产品名），源码里的顺序跟着桌面，
// 和那一帧的先后不一样，这两屏的文字按「有哪些」比，不按顺序。

const mobileFrames = import.meta.glob<string>(
  '../design/screens-mobile/*.html',
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

const SCREENS = [
  { name: '01-hero', component: HeroScreen },
  { name: '02-wall-renew', component: WallRenewScreen },
  { name: '04-creators', component: CreatorsScreen },
  { name: '06-ending', component: EndingScreen },
  { name: 'page-products-ads', component: ProductsAdsScreen },
  { name: 'page-products-creators', component: ProductsCreatorsScreen },
] as const;

type ScreenName = (typeof SCREENS)[number]['name'];

const rendered = new Map<ScreenName, string>();
const fileBySrc = new Map<string, string>();

/**
 * 手机上画出来的部分：动效版才有的东西（<template>、版本墙每格三面的那一份）、
 * 产品页第 2 屏静态帧里藏着的那四叠（屏幕外）都拿掉
 */
function phoneStill(name: ScreenName): string {
  const document = new Window().document;
  document.body.innerHTML = phoneView(rendered.get(name)!);
  for (const hidden of document.querySelectorAll(
    'template, [data-wall-depth], [data-phone-wall-depth], [data-phone-wall-badge], [data-ring-offstage]',
  )) {
    hidden.remove();
  }
  return document.body.innerHTML;
}

beforeAll(async () => {
  for (const file of exampleImageFiles) {
    fileBySrc.set((await preparePicture(file)).src, file);
  }
  const container = await AstroContainer.create();
  for (const screen of SCREENS) {
    rendered.set(screen.name, await container.renderToString(screen.component));
  }
});

/** 那一帧 <body> 里的内容，菜单按钮拿掉 */
function frame(name: ScreenName): string {
  const html = mobileFrames[`../design/screens-mobile/${name}.html`];
  if (!html) throw new Error(`手机稿里没有 ${name}.html`);
  return html
    .slice(html.indexOf('<body>') + '<body>'.length)
    .replace(/<button\b[\s\S]*?<\/button>/g, '');
}

function decode(value: string): string {
  return value
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}

function textRuns(html: string): string[] {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '')
    .split(/<[^>]+>/)
    .map((run) => decode(run).replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function descriptions(html: string): string[] {
  return [...html.matchAll(/\s(?:aria-label|alt)="([^"]+)"/g)].map((match) =>
    decode(match[1]!),
  );
}

/** <img> 和视频 <source> 用到的文件名（站点的地址反查回文件名） */
function mediaFiles(html: string): string[] {
  return [...html.matchAll(/<(?:img|source)\b[^>]*?\ssrc="([^"]+)"/g)].map(
    (match) => {
      const src = decode(match[1]!);
      return fileBySrc.get(src) ?? src.split('/').pop()!.split('?')[0]!;
    },
  );
}

const sorted = (values: string[]) => [...values].sort();

describe('手机：首页四屏和产品页第 2、3 屏照抄 design/screens-mobile/', () => {
  it.each(['04-creators', '06-ending', 'page-products-creators'] as const)(
    '%s：读得到的文字一字不差，顺序也一样',
    (name) => {
      expect(textRuns(phoneStill(name))).toEqual(textRuns(frame(name)));
    },
  );

  it.each(['01-hero', '02-wall-renew', 'page-products-ads'] as const)(
    '%s：读得到的文字一样（两边共用的几样跟着桌面的顺序，按「有哪些」比）',
    (name) => {
      expect(sorted(textRuns(phoneStill(name)))).toEqual(
        sorted(textRuns(frame(name))),
      );
    },
  );

  it.each(SCREENS.map((screen) => screen.name))(
    '%s：无障碍说明和那一帧一致',
    (name) => {
      expect(sorted(descriptions(phoneStill(name)))).toEqual(
        sorted(descriptions(frame(name))),
      );
    },
  );

  it.each(SCREENS.map((screen) => screen.name))(
    '%s：用到的图片和视频和那一帧一样',
    (name) => {
      expect(sorted(mediaFiles(phoneStill(name)))).toEqual(
        sorted(mediaFiles(frame(name))),
      );
    },
  );

  it('版本墙和产品页第 2 屏的说明：静态帧那一句；产品页第 2 屏手机上换成能左右滑的那一句（copy.md）', () => {
    expect(descriptions(phoneStill('02-wall-renew'))).toContain(
      RENEW_STILL_LABEL,
    );
    expect(descriptions(phoneStill('page-products-ads'))).toContain(
      ADS_RING_PHONE_LABEL,
    );
  });

  it('达人视频只出现在达人屏：手机上首页其余几屏和广告屏没有达人视频', () => {
    for (const name of [
      '01-hero',
      '02-wall-renew',
      '06-ending',
      'page-products-ads',
    ] as const) {
      expect(phoneStill(name), name).not.toMatch(/<video\b/);
    }
    expect(phoneStill('04-creators').match(/<video\b/g)).toHaveLength(1);
  });

  it('手机那一份里的图都是延迟加载，sizes 按手机写（一个像素数）', () => {
    for (const name of [
      '02-wall-renew',
      '04-creators',
      'page-products-ads',
      'page-products-creators',
    ] as const) {
      const document = new Window().document;
      document.body.innerHTML = rendered.get(name)!;
      const images = [...document.querySelectorAll('[data-phone="only"] img')];
      expect(images.length, name).toBeGreaterThan(0);
      for (const image of images) {
        expect(image.getAttribute('loading'), name).toBe('lazy');
        expect(image.getAttribute('sizes'), name).toMatch(/^\d+px$/);
      }
    }
  });
});

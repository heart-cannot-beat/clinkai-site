// 404 页（src/pages/404.astro）的文字。照抄 design/copy.md「404 页」，不要改写。

import { HOME_HREF } from './site';

/** 页面标题 */
export const NOT_FOUND_TITLE = 'ClinkAI 页面不存在';

/** 英文大标题，一项一行。后面跟一个平面的句号，是图形不是字符（TextPage 画） */
export const NOT_FOUND_HEADING = ['NOT', 'FOUND'] as const;

/** 标题下面的那段话，也用作这一页的描述 */
export const NOT_FOUND_LEAD =
  '这个地址没有对应的页面。可能是链接写错了，或者页面已经搬走。';

/** 回首页的按钮。箭头单独放，读屏时不念 */
export const NOT_FOUND_HOME = { label: '回首页', arrow: '→', href: HOME_HREF };

// 只给测试用：从设计交接包里取对照用的基准。

const DESIGN_TILE =
  /<div style="position: absolute; left: -?\d+px; top: -?\d+px; width: \d+px; height: \d+px; overflow: hidden; background: [^"]*">[\s\S]*?<\/div>/g;

/**
 * 从设计侧的 HTML（design/wall/preview*.html 这类整面墙的预览）里取出墙上的小图，按出现的顺序一张一项。
 * 预览页把第一张和 <head> 写在同一行、最后一张后面接着外层的 </div>，所以按小图本身的写法找，不按行。
 * 小图里面没有嵌套的 <div>（测试会查），取到第一个 </div> 为止就是一整张。
 */
export function designTiles(html: string): string[] {
  return html.match(DESIGN_TILE) ?? [];
}

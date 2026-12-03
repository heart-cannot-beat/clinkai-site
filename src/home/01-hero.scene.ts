// 首屏「一摞」的动效（M-02）。动法照 design/motion.md「01 首屏：一摞」和小样 design/motion/hero-prototype/。
// 进度怎么变由骨架的时间线给（onProgress）；画面里随时间动的（淡入、跟随、视差、浮动）逐帧画，
// 只在这一屏露在视口里时才画。公式在 hero-motion.ts，画面在 hero-stage.ts。
// 手机上（P-02）同一个场景、同样多的屏高，没有鼠标视差；别的不一样的几处在 hero-stage.ts。
import { defineScene } from '../scenes/define';
import { sound } from '../scenes/sound';
import { phoneStackScale } from './hero-motion';
import { mountHero } from './hero-stage';

export default defineScene(({ sticky, onProgress, layout }) => {
  const view = sticky.ownerDocument.defaultView;
  const scene = sticky.closest<HTMLElement>('[data-scene]');
  if (!view || !scene) throw new Error('首屏的场景不在页面里');

  // 手机上屏幕多宽、那一摞缩到几倍（矮屏上随屏高变，P-02b）：抽出来的板不能超出左右两边。
  // 屏高量固定层（100svh，和 CSS 用的是同一个高）。窗口大小变了再量
  let width = view.innerWidth;
  let stackScale = phoneStackScale(sticky.clientHeight);
  const measure = () => {
    width = view.innerWidth;
    stackScale = phoneStackScale(sticky.clientHeight);
  };
  view.addEventListener('resize', measure);

  const stage = mountHero(sticky, {
    sound,
    layout,
    screenWidth: () => width,
    phoneStackScale: () => stackScale,
    now: view.performance.now(),
    scrollTo(progress) {
      const top = scene.getBoundingClientRect().top + view.scrollY;
      const span = scene.offsetHeight - view.innerHeight;
      view.scrollTo({ top: top + progress * span, behavior: 'smooth' });
    },
  });

  onProgress((progress) => stage.setProgress(progress));
  // 先按当前进度画好第一帧，再交给骨架露出来：整摞这时还是透明的、从这时开始淡入，不会先闪一下静态帧
  stage.frame(view.performance.now());

  // ---------- 逐帧画：只在这一屏露在视口里时 ----------
  let frameId: number | undefined;
  const tick = (now: number) => {
    stage.frame(now);
    frameId = view.requestAnimationFrame(tick);
  };
  // 板上的 CSS 动画（#62）跟着一起走、一起停
  const start = () => {
    if (frameId === undefined) frameId = view.requestAnimationFrame(tick);
    stage.setPlaying(true);
  };
  const stop = () => {
    if (frameId !== undefined) view.cancelAnimationFrame(frameId);
    frameId = undefined;
    stage.setPlaying(false);
  };
  const observer =
    typeof view.IntersectionObserver === 'function'
      ? new view.IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) start();
          else stop();
        })
      : undefined;
  if (observer) observer.observe(scene);
  else start();

  // ---------- 鼠标视差：触屏不算；手机上没有（design/motion.md「手机版 · 01 首屏」） ----------
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType === 'touch' || layout === 'phone') return;
    stage.setPointer(
      (event.clientX / view.innerWidth) * 2 - 1,
      (event.clientY / view.innerHeight) * 2 - 1,
    );
  };
  view.addEventListener('pointermove', onPointer, { passive: true });

  // 声音：进场不响，打开声音也不重播进场（#66）；开关自己会响一声

  return () => {
    stop();
    observer?.disconnect();
    view.removeEventListener('pointermove', onPointer);
    view.removeEventListener('resize', measure);
    // 退回静态帧：声音一起关掉
    void sound.set(false);
    stage.destroy();
  };
});

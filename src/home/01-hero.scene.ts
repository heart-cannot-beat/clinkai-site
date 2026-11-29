// 首屏「一摞」的动效（M-02）。动法照 design/motion.md「01 首屏：一摞」和小样 design/motion/hero-prototype/。
// 进度怎么变由骨架的时间线给（onProgress）；画面里随时间动的（进场、跟随、视差、浮动）逐帧画，
// 只在这一屏露在视口里时才画。公式在 hero-motion.ts，画面在 hero-stage.ts。
import { defineScene } from '../scenes/define';
import { sound } from '../scenes/sound';
import { EXPLODE_END } from './hero-motion';
import { mountHero } from './hero-stage';

export default defineScene(({ sticky, onProgress }) => {
  const view = sticky.ownerDocument.defaultView;
  const scene = sticky.closest<HTMLElement>('[data-scene]');
  if (!view || !scene) throw new Error('首屏的场景不在页面里');

  const stage = mountHero(sticky, {
    sound,
    now: view.performance.now(),
    scrollTo(progress) {
      const top = scene.getBoundingClientRect().top + view.scrollY;
      const span = scene.offsetHeight - view.innerHeight;
      view.scrollTo({ top: top + progress * span, behavior: 'smooth' });
    },
  });

  onProgress((progress) => stage.setProgress(progress));
  // 先按当前进度画好第一帧，再交给骨架露出来：板还没落下来，不会先闪一下静态帧
  stage.frame(view.performance.now());

  // ---------- 逐帧画：只在这一屏露在视口里时 ----------
  let frameId: number | undefined;
  const tick = (now: number) => {
    stage.frame(now);
    frameId = view.requestAnimationFrame(tick);
  };
  const start = () => {
    if (frameId === undefined) frameId = view.requestAnimationFrame(tick);
  };
  const stop = () => {
    if (frameId !== undefined) view.cancelAnimationFrame(frameId);
    frameId = undefined;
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

  // ---------- 鼠标视差：触屏不算 ----------
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    stage.setPointer(
      (event.clientX / view.innerWidth) * 2 - 1,
      (event.clientY / view.innerHeight) * 2 - 1,
    );
  };
  view.addEventListener('pointermove', onPointer, { passive: true });

  // ---------- 声音 ----------
  // 还没炸开时打开声音：进场再播一遍，让人听到六块板落下的声音（小样的做法）
  const unsubscribe = sound.subscribe((on) => {
    if (on && stage.progress < EXPLODE_END) {
      stage.replayIntro(view.performance.now());
    }
  });

  // 字体加载完，图例的字宽会变：重新量一次细线的起点
  let alive = true;
  void sticky.ownerDocument.fonts?.ready.then(() => {
    if (alive) stage.measure();
  });

  return () => {
    alive = false;
    stop();
    observer?.disconnect();
    view.removeEventListener('pointermove', onPointer);
    unsubscribe();
    // 退回静态帧：声音一起关掉
    void sound.set(false);
    stage.destroy();
  };
});

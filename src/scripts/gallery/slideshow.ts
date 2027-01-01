/** Plays the photos full screen, one after the other, until it is closed. */
import { el } from '../dom';
import { still } from './motion';

export type Slide = { src: string; w: number; h: number; alt: string; album: string };
type Words = { slideshow: string; close: string; pause: string; play: string; next: string; previous: string };

const STAY = 5000;
const FADE = 1200;
const ICONS = {
  pause: 'M8 5v14M16 5v14',
  play: 'M8 5.5v13l10.5-6.5Z',
  next: 'm9 5 7 7-7 7',
  previous: 'm15 5-7 7 7 7',
  close: 'M6 6l12 12M18 6 6 18',
};
export function icon(name: keyof typeof ICONS) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `icon ${name}`);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

export function playSlideshow(slides: Slide[], t: Words) {
  let at = -1;
  let asked = 0;
  let paused = false;
  let failed = 0;
  let moves: Animation[] = [];
  let quiet = 0;

  const stage = el('div', { className: 'stage' });
  const bar = el('i');
  const album = el('b');
  const where = el('span');
  const button = (name: keyof typeof ICONS, label: string, onclick: () => void) => el('button', { type: 'button', 'aria-label': label, onclick }, icon(name));
  const hold = button('pause', t.pause, () => pause(!paused));
  const box = el(
    'dialog',
    { className: 'show', 'aria-label': t.slideshow },
    stage,
    el('div', { className: 'top' }, el('p', {}, album, where), button('close', t.close, () => box.close())),
    el('div', { className: 'keys' }, button('previous', t.previous, () => go(at - 1)), hold, button('next', t.next, () => go(at + 1))),
    el('div', { className: 'line' }, bar),
  );

  const wake = () => {
    box.classList.remove('calm');
    clearTimeout(quiet);
    quiet = window.setTimeout(() => !paused && box.classList.add('calm'), 2600);
  };
  function pause(yes: boolean) {
    paused = yes;
    moves.forEach((m) => (yes ? m.pause() : m.play()));
    hold.setAttribute('aria-label', yes ? t.play : t.pause);
    hold.replaceChildren(icon(yes ? 'play' : 'pause'));
    wake();
  }

  async function go(to: number) {
    const turn = ++asked;
    const i = (to + slides.length) % slides.length;
    const s = slides[i];
    const img = el('img', { src: s.src, alt: s.alt });
    try {
      await img.decode();
      failed = 0;
    } catch {
      // Skip a photo that does not load, and stop when none of them do.
      if (turn === asked && box.open) ++failed < slides.length ? go(to + 1) : box.close();
      return;
    }
    if (turn !== asked || !box.open) return;
    at = i;
    // Fill the screen only when that hides little of the photo. Otherwise show all of it.
    const screen = innerWidth / innerHeight;
    const shape = s.w / s.h;
    const fill = Math.min(screen / shape, shape / screen) > 0.72;
    const old = [...stage.children];
    const slide = el('div', { className: fill ? 'fill' : '' }, img);
    stage.append(slide);
    moves.forEach((m) => m.cancel());
    const fade = slide.animate({ opacity: [0, 1] }, { duration: old.length ? FADE : 500, easing: 'ease-in-out' });
    fade.finished.then(() => old.forEach((o) => o.remove()), () => {});
    const clock = bar.animate({ transform: ['scaleX(0)', 'scaleX(1)'] }, { duration: STAY, fill: 'forwards' });
    clock.onfinish = () => go(at + 1);
    moves = [clock];
    if (!still()) {
      // Every second photo pulls back instead of moving in.
      const way = ['scale(1.01)', `scale(1.09) translate(${i % 4 < 2 ? 1.2 : -1.2}%, -1%)`];
      moves.push(img.animate({ transform: i % 2 ? way.reverse() : way }, { duration: STAY + FADE, easing: 'linear', fill: 'forwards' }));
    }
    if (paused) moves.forEach((m) => m.pause());
    album.textContent = s.album;
    where.textContent = `${i + 1} / ${slides.length}`;
    new Image().src = slides[(i + 1) % slides.length].src;
  }

  // Tap to pause, swipe to move on.
  let x = 0;
  stage.addEventListener('pointerdown', (e) => (x = e.clientX));
  stage.addEventListener('pointerup', (e) => {
    const far = e.clientX - x;
    if (Math.abs(far) > 48) go(at + (far < 0 ? 1 : -1));
    else pause(!paused);
  });
  box.addEventListener('pointermove', wake);
  box.addEventListener('focusin', wake);
  box.addEventListener('keydown', (e) => {
    wake();
    if (e.key === 'ArrowRight') go(at + 1);
    else if (e.key === 'ArrowLeft') go(at - 1);
    else if (e.key === ' ' && !(e.target as Element).closest('button')) pause(!paused);
  });
  // Keep the phone's screen on while it plays.
  let lock: WakeLockSentinel | undefined;
  navigator.wakeLock?.request('screen').then(
    (l) => {
      if (box.open) lock = l;
      else l.release();
    },
    () => {},
  );
  box.addEventListener('close', () => {
    clearTimeout(quiet);
    asked++;
    moves.forEach((m) => m.cancel());
    lock?.release();
    document.documentElement.classList.remove('playing');
    box.remove();
  });
  document.documentElement.classList.add('playing');
  document.body.append(box);
  box.showModal();
  hold.focus();
  wake();
  go(0);
}

/** The moving parts of a client gallery. Everything here stands still when the visitor asked for less motion. */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The opening waits for the cover photo, but never longer than three seconds. */
export function openCover(cover: HTMLElement) {
  const img = cover.querySelector('img');
  const go = () => cover.classList.add('ready');
  if (!img) return go();
  setTimeout(go, 3000);
  img.decode().then(go, go);
}

/** Photos come up like a print in the developer: once, when loaded and in view, one after the other. */
export function develop(imgs: HTMLImageElement[]) {
  if (still()) return;
  let turn = 0;
  let last = 0;
  const seen = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        seen.unobserve(e.target);
        const img = e.target as HTMLImageElement;
        const go = () => {
          turn = performance.now() - last < 120 ? turn + 1 : 0;
          last = performance.now();
          img.style.animationDelay = `${Math.min(turn, 6) * 80}ms`;
          img.classList.replace('wait', 'up');
        };
        img.decode().then(go, go);
      }
    },
    { rootMargin: '0px 0px -6% 0px' },
  );
  for (const img of imgs) {
    img.classList.add('wait');
    seen.observe(img);
  }
}

/** With a mouse, a photo leans in towards the pointer. */
export function lean(wall: HTMLElement) {
  if (!matchMedia('(hover: hover)').matches || still()) return;
  wall.addEventListener('pointermove', (e) => {
    const a = (e.target as Element).closest<HTMLElement>('a[data-id]');
    if (!a) return;
    const r = a.getBoundingClientRect();
    a.style.setProperty('--at', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}% ${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
  });
}

/** Marks the album being looked at, and keeps its name in sight in the row of albums. */
export function followAlbums(nav: HTMLElement, sections: HTMLElement[]) {
  const links = [...nav.querySelectorAll('a')];
  const pill = nav.querySelector<HTMLElement>('.pill')!;
  let on = -1;
  const mark = (i: number, jump = false) => {
    if (i === on && !jump) return;
    on = i;
    links.forEach((a, n) => (n === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    const a = links[i];
    pill.hidden = !a;
    if (!a) return;
    pill.style.width = `${a.offsetWidth}px`;
    pill.style.translate = `${a.offsetLeft}px`;
    nav.scrollTo({ left: a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2, behavior: still() || jump ? 'auto' : 'smooth' });
  };
  const inView = new Set<number>();
  const seen = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const i = sections.indexOf(e.target as HTMLElement);
        e.isIntersecting ? inView.add(i) : inView.delete(i);
      }
      if (inView.size) mark(Math.max(...inView));
      else if (sections[0].getBoundingClientRect().top > 0) mark(-1);
    },
    { rootMargin: '-35% 0px -64% 0px' },
  );
  sections.forEach((s) => seen.observe(s));
  new ResizeObserver(() => mark(on, true)).observe(nav);
}

/** A heart jumps from the photo to the Favourites button, so it is clear where the photo went. */
export function flyHeart(from: Element, to: Element, svg: SVGElement) {
  const bump = () => to.animate({ scale: ['1', '1.07', '1'] }, { duration: 320, easing: 'ease-out' });
  if (still()) return;
  from.animate({ scale: ['1', '0.7', '1.35', '1'] }, { duration: 420, easing: 'ease-out' });
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  if (b.bottom < 0 || b.top > innerHeight) return;
  const x = a.left + a.width / 2 - 13;
  const y = a.top + a.height / 2 - 13;
  const dx = b.left + b.width / 2 - 13 - x;
  const dy = b.top + b.height / 2 - 13 - y;
  svg.classList.add('flying');
  svg.style.left = `${x}px`;
  svg.style.top = `${y}px`;
  document.body.append(svg);
  svg
    .animate(
      [
        { transform: 'translate(0, 0) scale(1)', easing: 'cubic-bezier(.2,.7,.4,1)' },
        { transform: `translate(${dx * 0.25}px, ${Math.min(-60, dy * 0.3)}px) scale(1.7) rotate(-12deg)`, offset: 0.35, easing: 'cubic-bezier(.6,0,.8,.5)' },
        { transform: `translate(${dx}px, ${dy}px) scale(0.7)` },
      ],
      { duration: 760 },
    )
    .finished.then(bump, () => {})
    .finally(() => svg.remove());
}

/** The big heart over a photo in the viewer. */
export function burstHeart(over: Element, svg: SVGElement) {
  svg.classList.add('burst');
  over.append(svg);
  const frames = still() ? { opacity: [0, 1, 1, 0] } : { opacity: [0, 1, 1, 0], scale: ['0.4', '1.15', '1', '1.25'] };
  svg
    .animate(frames, { duration: 900, easing: 'ease-out' })
    .finished.catch(() => {})
    .finally(() => svg.remove());
}

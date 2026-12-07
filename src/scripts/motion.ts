/**
 * VincyPix motion system
 * Lenis smooth scroll + GSAP ScrollTrigger.
 * Ideas remixed from free MotionSites designs: letter-rise titles (Tana Camps),
 * word fill on scroll (Orvante),
 * custom cursor dot + clip-path menu (Nature Portfolio).
 */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const root = document.documentElement;
root.classList.remove('no-js');
if (reduced) root.classList.add('reduced');

/* ───────────── Smooth scroll ───────────── */
let lenis: Lenis | null = null;
if (!reduced) {
  lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis!.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}
(window as any).__lenis = lenis;

/* Wait for the home intro film before playing load animations */
const introPending =
  !!document.getElementById('intro') && !sessionStorage.getItem('vp-intro') && !reduced &&
  !(navigator as any).connection?.saveData;
const whenReady = (fn: () => void) =>
  introPending ? addEventListener('intro:done', fn, { once: true }) : fn();

/* anchor links through Lenis */
document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href')!;
    if (id.length < 2) return;
    const el = document.querySelector(id);
    if (!el) return;
    e.preventDefault();
    lenis ? lenis.scrollTo(el as HTMLElement, { offset: -40 }) : el.scrollIntoView({ behavior: 'smooth' });
  });
});

/* ───────────── Split letters ───────────── */
function split(el: HTMLElement) {
  if (el.dataset.splitDone) return;
  el.dataset.splitDone = '1';
  el.classList.add('split');
  const walk = (node: Node) => {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === 3) {
        const text = child.textContent || '';
        const frag = document.createDocumentFragment();
        text.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            frag.append(document.createTextNode(' '));
            return;
          }
          const w = document.createElement('span');
          w.className = 'word';
          [...part].forEach((c) => {
            const s = document.createElement('span');
            s.className = 'ch';
            s.textContent = c;
            w.append(s);
          });
          frag.append(w);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === 1 && !(child as HTMLElement).dataset.keep) {
        walk(child);
      }
    });
  };
  walk(el);
  el.setAttribute('aria-label', el.textContent?.replace(/\s+/g, ' ').trim() || '');
  el.querySelectorAll('.word').forEach((w) => w.setAttribute('aria-hidden', 'true'));
}

document.querySelectorAll<HTMLElement>('[data-split]').forEach((el) => {
  split(el);
  if (reduced) return;
  const chars = el.querySelectorAll('.ch');
  const pills = el.querySelectorAll('[data-pill]');
  const immediate = el.dataset.split === 'load';
  const tl = gsap.timeline({ paused: true, delay: immediate ? Number(el.dataset.delay || 0.2) : 0 });
  tl.from(chars, {
    yPercent: 60,
    rotate: 4,
    opacity: 0,
    filter: 'blur(8px)',
    duration: 1.05,
    ease: 'power3.out',
    stagger: Number(el.dataset.stagger || 0.028),
  });
  if (pills.length) {
    tl.from(pills, { scale: 0, duration: 1.1, ease: 'back.out(2)', stagger: 0.12 }, 0.2);
    tl.from(el.querySelectorAll('[data-pill] img'), { scale: 1.5, duration: 1.4, ease: 'power3.out' }, 0.2);
  }
  if (immediate) whenReady(() => tl.play());
  else ScrollTrigger.create({ trigger: el, start: 'top 82%', once: true, onEnter: () => tl.play() });
});

/* ───────────── Generic reveals ───────────── */
if (!reduced) {
  ScrollTrigger.batch('[data-reveal="up"]', {
    start: 'top 88%',
    once: true,
    onEnter: (els) =>
      gsap.to(els, { opacity: 1, y: 0, duration: 1.1, ease: 'power3.out', stagger: 0.09, overwrite: true }),
  });

  gsap.utils.toArray<HTMLElement>('[data-reveal="img"]').forEach((el) => {
    const img = el.querySelector('img');
    const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 85%', once: true } });
    tl.to(el, { clipPath: 'inset(0% 0 0 0)', duration: 1.3, ease: 'expo.out' });
    if (img) tl.from(img, { scale: 1.25, duration: 1.8, ease: 'expo.out' }, 0);
  });

  /* Parallax: data-parallax="0.15" moves the inner image while scrolling */
  gsap.utils.toArray<HTMLElement>('[data-parallax]').forEach((el) => {
    const amt = Number(el.dataset.parallax || 0.12) * 100;
    const target = (el.querySelector('img, video') as HTMLElement) || el;
    gsap.fromTo(
      target,
      { yPercent: -amt / 2, scale: 1 + amt / 100 },
      {
        yPercent: amt / 2,
        ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true },
      },
    );
  });
} else {
  document.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
    el.style.opacity = '1';
    el.style.transform = 'none';
    el.style.clipPath = 'none';
  });
}

/* ───────────── Counters ───────────── */
document.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
  const end = Number(el.dataset.count);
  const suffix = el.dataset.suffix || '';
  if (reduced) {
    el.textContent = end.toLocaleString('en-US') + suffix;
    return;
  }
  const obj = { v: 0 };
  ScrollTrigger.create({
    trigger: el,
    start: 'top 90%',
    once: true,
    onEnter: () =>
      gsap.to(obj, {
        v: end,
        duration: 2,
        ease: 'power2.out',
        onUpdate: () => (el.textContent = Math.round(obj.v).toLocaleString('en-US') + suffix),
      }),
  });
});

/* ───────────── Word fill (grey → light) ───────────── */
document.querySelectorAll<HTMLElement>('[data-fill]').forEach((el) => {
  const words = (el.textContent || '').trim().split(/\s+/);
  el.setAttribute('aria-label', words.join(' '));
  el.innerHTML = words.map((w) => `<span class="fw" aria-hidden="true">${w}</span>`).join(' ');
  const spans = el.querySelectorAll<HTMLElement>('.fw');
  if (reduced) {
    spans.forEach((s) => (s.style.opacity = '1'));
    return;
  }
  spans.forEach((s) => (s.style.opacity = '0.18'));
  gsap.to(spans, {
    opacity: 1,
    ease: 'none',
    stagger: 0.1,
    scrollTrigger: { trigger: el, start: 'top 75%', end: 'bottom 45%', scrub: true },
  });
});

/* ───────────── Horizontal pinned gallery ───────────── */
const hMedia = gsap.matchMedia();
hMedia.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
  document.querySelectorAll<HTMLElement>('[data-hscroll]').forEach((section) => {
    const track = section.querySelector<HTMLElement>('[data-track]');
    if (!track) return;
    const distance = () => track.scrollWidth - window.innerWidth;
    const tween = gsap.to(track, {
      x: () => -distance(),
      ease: 'none',
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: () => `+=${distance()}`,
        pin: true,
        scrub: 0.6,
        invalidateOnRefresh: true,
      },
    });
    track.querySelectorAll<HTMLElement>('[data-hs-img]').forEach((img) => {
      gsap.fromTo(
        img,
        { xPercent: -8 },
        {
          xPercent: 8,
          ease: 'none',
          scrollTrigger: {
            trigger: img.parentElement,
            containerAnimation: tween,
            start: 'left right',
            end: 'right left',
            scrub: true,
          },
        },
      );
    });
  });
});

/* ───────────── Home hero: viewfinder reel ───────────── */
const reel = document.querySelector<HTMLElement>('[data-reel]');
if (reel) {
  const slides = [...reel.querySelectorAll<HTMLElement>('[data-reel-slide]')];
  const ambs = [...reel.querySelectorAll<HTMLElement>('[data-reel-amb]')];
  const gos = [...reel.querySelectorAll<HTMLButtonElement>('[data-reel-go]')];
  const barSets = [...reel.querySelectorAll<HTMLElement>('.index [data-reel-bar]')];
  const dashes = [...reel.querySelectorAll<HTMLElement>('.bars [data-reel-bar]')];
  const num = reel.querySelector<HTMLElement>('[data-reel-num]')!;
  const exif = reel.querySelector<HTMLElement>('[data-reel-exif]')!;
  const place = reel.querySelector<HTMLElement>('[data-reel-place]')!;
  const toggle = reel.querySelector<HTMLButtonElement>('[data-reel-toggle]')!;
  const hud = reel.querySelector<HTMLElement>('.hud.bottom')!;
  const data: { exif: string; place: string }[] = JSON.parse(
    reel.querySelector('[data-reel-data]')?.textContent || '[]',
  );
  const HOLD = 5.5;
  let cur = 0;
  let paused = reduced;
  let inView = true;
  let progress: gsap.core.Tween | null = null;
  let zoom: gsap.core.Tween | null = null;

  const bars = (i: number) => [barSets[i], dashes[i]].filter(Boolean);
  const kenBurns = (i: number) => {
    zoom?.kill();
    const im = slides[i].querySelector('img');
    if (im && !reduced) zoom = gsap.fromTo(im, { scale: 1.12 }, { scale: 1, duration: HOLD + 1.4, ease: 'none' });
  };
  const run = () => {
    progress?.kill();
    if (paused || !inView) return;
    const from = Number(gsap.getProperty(bars(cur)[0], 'scaleX')) || 0;
    progress = gsap.fromTo(
      bars(cur),
      { scaleX: from },
      { scaleX: 1, duration: HOLD * (1 - from), ease: 'none', onComplete: () => show((cur + 1) % slides.length) },
    );
  };
  const show = (next: number) => {
    if (next === cur) return;
    const prev = cur;
    cur = next;
    progress?.kill();
    slides.forEach((s, i) => s.toggleAttribute('aria-hidden', i !== next));
    ambs.forEach((a, i) => a.classList.toggle('on', i === next));
    gos.forEach((g, i) => {
      g.classList.toggle('on', i === next);
      g.toggleAttribute('aria-current', i === next);
    });
    dashes.forEach((dsh, i) => dsh.parentElement!.classList.toggle('on', i === next));
    // finished bars stay full, upcoming bars empty
    [...barSets, ...dashes].forEach((b) => gsap.set(b, { scaleX: 0 }));
    for (let i = 0; i < next; i++) gsap.set(dashes[i] ?? [], { scaleX: 1 });

    hud.classList.add('swap');
    setTimeout(() => {
      num.textContent = String(next + 1).padStart(2, '0');
      if (data[next]) {
        exif.textContent = data[next].exif;
        place.textContent = data[next].place;
      }
      hud.classList.remove('swap');
    }, reduced ? 0 : 380);

    const inS = slides[next];
    const outS = slides[prev];
    if (reduced) {
      outS.classList.remove('on');
      inS.classList.add('on');
      gsap.set(outS, { clearProps: 'clipPath' });
      return;
    }
    gsap.set(inS, { zIndex: 2, clipPath: 'inset(100% 0 0 0)' });
    inS.classList.add('on');
    kenBurns(next);
    gsap
      .timeline({
        onComplete: () => {
          outS.classList.remove('on');
          gsap.set(outS, { clearProps: 'zIndex,clipPath' });
          gsap.set(outS.querySelector('img'), { clearProps: 'yPercent' });
          gsap.set(inS, { clearProps: 'zIndex' });
        },
      })
      .to(inS, { clipPath: 'inset(0% 0 0 0)', duration: 1.15, ease: 'expo.inOut' }, 0)
      .to(outS.querySelector('img'), { yPercent: -8, duration: 1.15, ease: 'expo.inOut' }, 0);
    run();
  };

  gos.forEach((g, i) =>
    g.addEventListener('click', () => {
      show(i);
      run();
    }),
  );
  const setPaused = (p: boolean) => {
    paused = p;
    reel.classList.toggle('paused', p);
    toggle.setAttribute('aria-label', (p ? toggle.dataset.play : toggle.dataset.pause) || '');
    if (p) progress?.pause();
    else run();
  };
  toggle.addEventListener('click', () => setPaused(!paused));
  if (reduced) setPaused(true);

  whenReady(() => {
    reel.classList.add('ready');
    kenBurns(0);
    gsap.delayedCall(1.2, run);
  });

  if (!reduced) {
    ScrollTrigger.create({
      trigger: reel,
      start: 'top top',
      end: 'bottom top',
      onToggle: (st) => {
        inView = st.isActive;
        if (inView) run();
        else progress?.pause();
      },
    });
    // scroll-out: frame sinks back, headline lines drift apart, room darkens
    gsap
      .timeline({ scrollTrigger: { trigger: reel, start: 'top top', end: 'bottom top', scrub: true } })
      .to('[data-reel-frame]', { scale: 0.86, yPercent: -6, ease: 'none' }, 0)
      .to('[data-reel-l1]', { xPercent: -18, ease: 'none' }, 0)
      .to('[data-reel-l2]', { xPercent: 14, ease: 'none' }, 0)
      .to(reel.querySelector('.ambient'), { opacity: 0.35, ease: 'none' }, 0);
  }
}

/* ───────────── Magnetic buttons ───────────── */
if (fine && !reduced) {
  document.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((el) => {
    const xTo = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - r.left - r.width / 2) * 0.25);
      yTo((e.clientY - r.top - r.height / 2) * 0.35);
    });
    el.addEventListener('pointerleave', () => {
      xTo(0);
      yTo(0);
    });
  });
}

/* ───────────── Custom cursor (Nature Portfolio idea) ───────────── */
const dot = document.getElementById('cursor');
if (dot && fine && !reduced) {
  dot.hidden = false;
  const label = dot.querySelector('span')!;
  const xTo = gsap.quickTo(dot, 'x', { duration: 0.35, ease: 'power3' });
  const yTo = gsap.quickTo(dot, 'y', { duration: 0.35, ease: 'power3' });
  addEventListener('pointermove', (e) => {
    dot.style.opacity = '1';
    xTo(e.clientX);
    yTo(e.clientY);
  });
  document.addEventListener('pointerover', (e) => {
    const t = e.target as HTMLElement;
    const view = t.closest<HTMLElement>('[data-cursor]');
    if (view) {
      dot.className = 'is-view';
      label.textContent = view.dataset.cursor || '';
    } else if (t.closest('a, button, input, select, textarea, label')) {
      dot.className = 'is-link';
      label.textContent = '';
    } else {
      dot.className = '';
      label.textContent = '';
    }
  });
  document.addEventListener('pointerleave', () => (dot.style.opacity = '0'));
  document.addEventListener('pointerenter', () => (dot.style.opacity = '1'));
}

/* ───────────── Menu (clip-path wipe) ───────────── */
const menuBtn = document.getElementById('menuBtn');
const menu = document.getElementById('menu');
if (menuBtn && menu) {
  const setOpen = (open: boolean) => {
    document.body.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menu.toggleAttribute('inert', !open);
    open ? lenis?.stop() : lenis?.start();
    if (open && !reduced) {
      gsap.fromTo(
        menu.querySelectorAll('[data-menu-item]'),
        { yPercent: 110 },
        { yPercent: 0, duration: 1, ease: 'expo.out', stagger: 0.05, delay: 0.25 },
      );
    }
  };
  menuBtn.addEventListener('click', () => setOpen(menuBtn.getAttribute('aria-expanded') !== 'true'));
  menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuBtn.getAttribute('aria-expanded') === 'true') setOpen(false);
  });
}

/* Header turns solid after scrolling */
const header = document.getElementById('siteHeader');
if (header) {
  ScrollTrigger.create({
    start: 'top -80',
    onUpdate: (self) => header.classList.toggle('is-scrolled', self.scroll() > 80),
  });
}

addEventListener('load', () => ScrollTrigger.refresh());
document.fonts?.ready.then(() => ScrollTrigger.refresh());

export { gsap, ScrollTrigger, lenis, reduced, fine };

// Hero background: a grid that gets stamped. Stamps land on their own, and wherever you click.
// Plain canvas drawing, no libraries.

type Cell = [row: number, col: number];
interface Shape {
  cells: Cell[];
  rows: number;
  cols: number;
}
interface Stamp {
  shape: Shape;
  r: number;
  c: number;
  color: string;
  cx: number;
  cy: number;
  born: number;
  life: number;
  alpha: number;
}
interface Ring {
  cx: number;
  cy: number;
  size: number;
  color: string;
  born: number;
}
interface Drop {
  x: number;
  y: number;
  dx: number;
  dy: number;
  r: number;
  color: string;
  born: number;
}
interface SpawnOptions {
  minCol?: number;
  delay?: number;
  life?: number;
  alpha?: number;
}

const COLORS = ['#E5483A', '#3D74D6', '#F2BF3A', '#3FAE6C', '#A26BD0', '#EE8AB2'];
const SHAPES: Shape[] = [
  ['###'], ['#', '#', '#'], ['####'], ['##', '##'], ['#.', '##'], ['.#', '##'],
  ['###', '.#.'], ['.#.', '###'], ['#.', '#.', '##'], ['###', '..#'], ['.##', '##.'],
  ['##.', '.##'], ['.#.', '###', '.#.'], ['#.#', '###'], ['###', '###'],
].map((rows) => {
  const cells: Cell[] = [];
  rows.forEach((row, r) => Array.from(row).forEach((ch, c) => ch === '#' && cells.push([r, c])));
  return { cells, rows: rows.length, cols: Math.max(...rows.map((l) => l.length)) };
});

const LIFE = 7500; // how long an automatic stamp stays (ms)
const FADE = 2000; // fade-out at the end of its life
const SLAM = 210; // time for a stamp to land
const MAX_STAMPS = 48;

const rnd = (n: number) => Math.floor(Math.random() * n);
const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  if (g.roundRect) {
    g.roundRect(x, y, w, h, r);
    return;
  }
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/**
 * @param hero    the section the canvas fills
 * @param canvas  the canvas to draw on
 * @param avoid   selector for text inside `hero`; automatic stamps stay to the right of it when there is room
 */
export function stampField(hero: HTMLElement, canvas: HTMLCanvasElement, avoid: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  let W = 0;
  let H = 0;
  let dpr = 1;
  let cs = 56;
  let gap = 7;
  let step = 63;
  let cols = 0;
  let rows = 0;
  let ox = 0;
  let oy = 0;
  let minCol = 0;
  let autoAlpha = 1;
  let gridLayer: HTMLCanvasElement | null = null;
  let stamps: Stamp[] = [];
  let rings: Ring[] = [];
  let drops: Drop[] = [];
  let hover: { r: number; c: number } | null = null;
  let running = false;
  let visible = true;
  let raf = 0;
  let nextAuto = 0;

  function resize() {
    const rect = hero.getBoundingClientRect();
    W = rect.width;
    H = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    cs = W < 640 ? 40 : W < 1100 ? 50 : 58;
    gap = Math.round(cs * 0.12);
    step = cs + gap;
    cols = Math.ceil(W / step) + 1;
    rows = Math.ceil(H / step) + 1;
    ox = Math.round((W - (cols * step - gap)) / 2);
    oy = Math.round((H - (rows * step - gap)) / 2);

    gridLayer = document.createElement('canvas');
    gridLayer.width = canvas.width;
    gridLayer.height = canvas.height;
    const g = gridLayer.getContext('2d');
    if (g) {
      g.scale(dpr, dpr);
      g.strokeStyle = 'rgba(255, 238, 214, 0.06)';
      g.lineWidth = 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          roundRect(g, ox + c * step + 0.5, oy + r * step + 0.5, cs - 1, cs - 1, cs * 0.18);
          g.stroke();
        }
      }
    }

    // Free area = right of the widest piece of text. offsetLeft/offsetWidth ignore the
    // letters' slam-in transforms, so the measurement is stable while they animate.
    let textRight = 0;
    hero.querySelectorAll<HTMLElement>(avoid).forEach((el) => {
      let left = 0;
      let node: HTMLElement | null = el;
      while (node && node !== hero) {
        left += node.offsetLeft;
        node = node.offsetParent as HTMLElement | null;
      }
      if (node === hero) textRight = Math.max(textRight, left + el.offsetWidth);
    });
    const firstFree = Math.ceil((textRight + 24 - ox) / step);
    if (cols - firstFree >= 4) {
      minCol = firstFree;
      autoAlpha = 1;
    } else {
      minCol = 0;
      autoAlpha = 0.55;
    }

    stamps = [];
    rings = [];
    drops = [];
    if (reduceMotion) seedStill();
    else intro();
    draw(performance.now());
  }

  /** Place a random stamp so that cell (r0, c0) is one of its cells. */
  function spawn(r0: number, c0: number, now: number, opts: SpawnOptions = {}) {
    const shape = SHAPES[rnd(SHAPES.length)];
    const anchor = shape.cells[rnd(shape.cells.length)];
    const r = r0 - anchor[0];
    let c = c0 - anchor[1];
    if (opts.minCol != null) c = Math.max(c, opts.minCol);
    const color = COLORS[rnd(COLORS.length)];
    const cx = ox + c * step + (shape.cols * step - gap) / 2;
    const cy = oy + r * step + (shape.rows * step - gap) / 2;
    const born = now + (opts.delay ?? 0);
    stamps.push({ shape, r, c, color, cx, cy, born, life: opts.life ?? LIFE, alpha: opts.alpha ?? 1 });
    if (stamps.length > MAX_STAMPS) stamps.shift();
    if (reduceMotion) return;

    const size = Math.max(shape.cols, shape.rows) * step;
    rings.push({ cx, cy, size, color, born: born + SLAM });
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = size * (0.35 + Math.random() * 0.7);
      drops.push({
        x: cx + Math.cos(a) * size * 0.3,
        y: cy + Math.sin(a) * size * 0.3,
        dx: Math.cos(a) * dist,
        dy: Math.sin(a) * dist,
        r: 1.5 + Math.random() * 3,
        color,
        born: born + SLAM,
      });
    }
  }

  function autoSpawn(now: number, extra: SpawnOptions = {}) {
    spawn(1 + rnd(rows - 1), minCol + rnd(cols - minCol), now, { alpha: autoAlpha, minCol, ...extra });
  }

  function intro() {
    const now = performance.now();
    for (let i = 0; i < 6; i++) autoSpawn(now, { delay: 500 + i * 220 });
  }

  function seedStill() {
    for (let i = 0; i < 12; i++) autoSpawn(-1e9, { life: Infinity });
  }

  function draw(now: number) {
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (gridLayer) ctx.drawImage(gridLayer, 0, 0, W, H);

    stamps = stamps.filter((s) => now - s.born <= s.life);

    for (const s of stamps) {
      const t = now - s.born;
      if (t < 0) continue;
      const p = Math.min(1, t / SLAM);
      const scale = 1 + (1 - easeOut(p)) * 0.75;
      let a = Math.min(1, t / 110) * s.alpha;
      if (t > s.life - FADE) a *= Math.max(0, (s.life - t) / FADE);
      const glow = t > SLAM && t < SLAM + 500 ? 1 - (t - SLAM) / 500 : 0;

      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(s.cx, s.cy);
      ctx.scale(scale, scale);
      ctx.translate(-s.cx, -s.cy);
      if (p < 1) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 24 * (1 - p);
        ctx.shadowOffsetY = 26 * (1 - p);
      } else if (glow > 0) {
        ctx.shadowColor = s.color;
        ctx.shadowBlur = 34 * glow;
      }
      ctx.fillStyle = s.color;
      for (const [cr, cc] of s.shape.cells) {
        roundRect(ctx, ox + (s.c + cc) * step, oy + (s.r + cr) * step, cs, cs, cs * 0.18);
        ctx.fill();
      }
      // inner seal border, like the logo
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.3)';
      ctx.lineWidth = Math.max(1.5, cs * 0.035);
      const inset = cs * 0.14;
      for (const [cr, cc] of s.shape.cells) {
        roundRect(ctx, ox + (s.c + cc) * step + inset, oy + (s.r + cr) * step + inset, cs - inset * 2, cs - inset * 2, cs * 0.1);
        ctx.stroke();
      }
      ctx.restore();
    }

    rings = rings.filter((g) => now - g.born <= 700);
    for (const g of rings) {
      const t = now - g.born;
      if (t < 0) continue;
      const p = t / 700;
      const sz = g.size * (0.7 + easeOut(p) * 0.9);
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.75;
      ctx.strokeStyle = g.color;
      ctx.lineWidth = 2.5 * (1 - p) + 0.5;
      roundRect(ctx, g.cx - sz / 2, g.cy - sz / 2, sz, sz, sz * 0.2);
      ctx.stroke();
      ctx.restore();
    }

    drops = drops.filter((d) => now - d.born <= 650);
    for (const d of drops) {
      const t = now - d.born;
      if (t < 0) continue;
      const p = t / 650;
      const k = easeOut(p);
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x + d.dx * k, d.y + d.dy * k, d.r * (1 - p * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (hover) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 122, 107, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.shadowColor = 'rgba(229, 72, 58, 0.9)';
      ctx.shadowBlur = 16;
      roundRect(ctx, ox + hover.c * step + 0.75, oy + hover.r * step + 0.75, cs - 1.5, cs - 1.5, cs * 0.18);
      ctx.stroke();
      ctx.restore();
    }
  }

  function frame(now: number) {
    if (!running) return;
    if (now >= nextAuto) {
      autoSpawn(now);
      nextAuto = now + 650 + Math.random() * 650;
    }
    draw(now);
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (running || reduceMotion) return;
    running = true;
    nextAuto = performance.now() + 1800;
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  function cellAt(e: MouseEvent) {
    const rect = hero.getBoundingClientRect();
    return {
      r: Math.floor((e.clientY - rect.top - oy) / step),
      c: Math.floor((e.clientX - rect.left - ox) / step),
    };
  }
  const onControl = (e: Event) => (e.target as Element).closest('a, button') !== null;

  hero.addEventListener('click', (e) => {
    if (onControl(e)) return;
    const cell = cellAt(e);
    spawn(cell.r, cell.c, performance.now(), reduceMotion ? { life: Infinity } : {});
    if (!running) draw(performance.now());
  });

  if (finePointer) {
    hero.addEventListener('pointermove', (e) => {
      hover = onControl(e) ? null : cellAt(e);
      if (!running) draw(performance.now());
    });
    hero.addEventListener('pointerleave', () => {
      hover = null;
      if (!running) draw(performance.now());
    });
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      if (visible && !document.hidden) start();
      else stop();
    }).observe(hero);
  } else {
    start();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (visible) start();
  });

  // Phones change height when the address bar hides: only rebuild when the size really changes.
  let resizeTimer = 0;
  let lastW = hero.getBoundingClientRect().width;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const rect = hero.getBoundingClientRect();
      if (Math.abs(rect.width - lastW) < 2 && Math.abs(rect.height - H) < 120) return;
      lastW = rect.width;
      resize();
    }, 150);
  });

  resize();
}

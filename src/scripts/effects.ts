// Small page effects. Each one does nothing if its elements are not on the page.

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Wrap every letter of [data-split] elements in a span, so the letters can slam in one by one. */
export function splitLetters(): void {
  document.querySelectorAll<HTMLElement>('[data-split]').forEach((el) => {
    let i = 0;
    // innerText keeps the line breaks between block-level lines ("Pressed" / "with care.")
    el.setAttribute('aria-label', el.innerText.replace(/\s+/g, ' ').trim());
    const walk = (node: Node) => {
      Array.from(node.childNodes).forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          const frag = document.createDocumentFragment();
          Array.from(child.textContent ?? '').forEach((ch) => {
            if (/\s/.test(ch)) {
              frag.appendChild(document.createTextNode(ch));
              return;
            }
            const span = document.createElement('span');
            span.className = 'ch';
            span.textContent = ch;
            span.setAttribute('aria-hidden', 'true');
            span.style.setProperty('--i', String(i++));
            frag.appendChild(span);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          walk(child);
        }
      });
    };
    walk(el);
  });
}

/** Fade [data-reveal] elements in as they scroll into view. */
export function revealOnScroll(): void {
  const els = document.querySelectorAll<HTMLElement>('[data-reveal]');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-in'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.15, rootMargin: '0px 0px -40px 0px' },
  );
  els.forEach((el) => io.observe(el));
}

/** Light up the words of [data-words] one by one as the block scrolls past. Words inside <em> glow red. */
export function wordsOnScroll(): void {
  document.querySelectorAll<HTMLElement>('[data-words]').forEach((block) => {
    const words: HTMLElement[] = [];
    const walk = (node: Node, hot: boolean) => {
      Array.from(node.childNodes).forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          const frag = document.createDocumentFragment();
          (child.textContent ?? '').split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) {
              frag.appendChild(document.createTextNode(part));
              return;
            }
            const span = document.createElement('span');
            span.className = hot ? 'w hot' : 'w';
            span.textContent = part;
            words.push(span);
            frag.appendChild(span);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          walk(child, hot || (child as Element).tagName === 'EM');
        }
      });
    };
    walk(block, false);

    if (reduceMotion) {
      words.forEach((w) => w.classList.add('on'));
      return;
    }
    let queued = false;
    const update = () => {
      queued = false;
      const r = block.getBoundingClientRect();
      const vh = window.innerHeight;
      const progress = (vh * 0.85 - r.top) / (r.height + vh * 0.3);
      const lit = Math.round(Math.min(1, Math.max(0, progress)) * words.length);
      words.forEach((w, i) => w.classList.toggle('on', i < lit));
    };
    const queue = () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(update);
      }
    };
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    update();
  });
}

/** A soft light that follows the pointer over [data-spotlight] cards. */
export function spotlight(): void {
  document.querySelectorAll<HTMLElement>('[data-spotlight]').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });
}

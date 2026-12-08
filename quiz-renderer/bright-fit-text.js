// Injected into the page. Usage: await page.evaluate(window.__fitAll)
// Elements: data-fit data-min="40" data-max="72" [data-single-line]
window.__fitAll = function () {
  const warnings = [];
  const overflows = (el, single) =>
    el.scrollHeight > el.clientHeight + 1 || (single && el.scrollWidth > el.clientWidth + 1);

  document.querySelectorAll('[data-fit]').forEach((el) => {
    const min = +el.dataset.min || 32;
    const max = +el.dataset.max || 72;
    const single = el.hasAttribute('data-single-line');
    const fits = (size, nowrap) => {
      el.style.fontSize = size + 'px';
      el.style.whiteSpace = nowrap ? 'nowrap' : 'normal';
      return !overflows(el, nowrap);
    };
    // Pass 1: single line (options). Pass 2: wrapped.
    const search = (nowrap) => {
      let lo = min, hi = max, best = null;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (fits(mid, nowrap)) { best = mid; lo = mid + 1; } else hi = mid - 1;
      }
      return best;
    };
    let size = single ? search(true) : null;
    if (size !== null) { fits(size, true); return; }
    size = search(false);
    if (size === null) {
      fits(min, false);
      // Truncate at sentence boundary, never mid-word
      if (el.hasAttribute('data-truncate')) {
        let text = el.textContent;
        while (overflows(el, false) && text.length > 20) {
          const cut = Math.max(text.lastIndexOf('।', text.length - 2), text.lastIndexOf('.', text.length - 2));
          text = cut > 20 ? text.slice(0, cut + 1) : text.slice(0, text.lastIndexOf(' ')) + '…';
          el.textContent = text;
        }
      }
      warnings.push(`min font hit: ${el.id || el.className}`);
    } else fits(size, false);
  });
  return warnings;
};

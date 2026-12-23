// The browser of an Xbox zooms the whole page with the triggers and the right stick, exactly what you drive with. The picture
// then zoomed in by itself, up to an empty white piece of the page, and only loading the page again put it back.
// - ask the browser not to zoom, in every way there is
// - when it did all the same: make the page that much smaller, so that you see exactly the same as before
export function keepPageSize({ wanted, view = globalThis.visualViewport, page = document.documentElement, note = () => {} }) {
  addEventListener('wheel', (e) => { if (e.ctrlKey && wanted()) e.preventDefault(); }, { passive: false }); // zooming arrives as a wheel with Ctrl
  const meta = document.querySelector('meta[name=viewport]');
  let asked = false, undone = false;
  const check = () => {
    const on = wanted();
    if (on !== asked && meta) { // only while a controller is used: somebody else may need to zoom to read
      asked = on;
      meta.content = meta.content.replace(/,\s*(minimum|maximum)-scale=1|,\s*user-scalable=no/g, '') + (on ? ', minimum-scale=1, maximum-scale=1, user-scalable=no' : '');
    }
    if (!view) return;
    const zoomed = on && view.scale > 1.01;
    if (!zoomed && !undone) return;
    if (zoomed && !undone) note(`page zoomed in ${view.scale.toFixed(2)} times`);
    undone = zoomed;
    page.style.transformOrigin = zoomed ? '0 0' : '';
    page.style.transform = zoomed ? `translate(${view.offsetLeft}px, ${view.offsetTop}px) scale(${1 / view.scale})` : '';
  };
  view?.addEventListener('resize', check); view?.addEventListener('scroll', check);
  return check;
}

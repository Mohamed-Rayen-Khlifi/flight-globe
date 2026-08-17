// Fullscreen media viewer. openLightbox(items, index, kind, id)
// items: [{file, caption?}]. Esc / click-outside closes; ←/→ navigate.
import { mediaType, mediaUrl } from '../lib/media.js';

export function openLightbox(items, index, kind, id) {
  let i = index;
  const box = document.createElement('div');
  box.id = 'lightbox';

  const render = () => {
    const m = items[i];
    const url = mediaUrl(kind, id, m.file);
    const media =
      mediaType(m.file) === 'video'
        ? `<video src="${url}" controls autoplay></video>`
        : `<img src="${url}" alt="">`;
    box.innerHTML = `
      <button class="lb-close" title="Close">✕</button>
      ${items.length > 1 ? '<button class="lb-prev">‹</button><button class="lb-next">›</button>' : ''}
      <div class="lb-content">${media}
        ${m.caption ? `<div class="lb-caption">${escText(m.caption)}</div>` : ''}
        <div class="lb-count">${i + 1} / ${items.length}</div>
      </div>`;
    box.querySelector('.lb-close').onclick = close;
    box.querySelector('.lb-prev')?.addEventListener('click', () => step(-1));
    box.querySelector('.lb-next')?.addEventListener('click', () => step(1));
  };

  const step = (d) => {
    i = (i + d + items.length) % items.length;
    render();
  };

  const onKey = (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
    e.stopPropagation();
  };

  function close() {
    document.removeEventListener('keydown', onKey, true);
    box.remove();
  }

  box.onclick = (e) => e.target === box && close();
  document.addEventListener('keydown', onKey, true);
  render();
  document.body.appendChild(box);
}

function escText(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

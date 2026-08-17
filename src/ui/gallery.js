// Thumbnail grid. renderGallery(container, items, kind, id)
import { mediaType, mediaUrl } from '../lib/media.js';
import { openLightbox } from './lightbox.js';

export function renderGallery(container, items, kind, id) {
  if (!items?.length) return;
  const grid = document.createElement('div');
  grid.className = 'gallery';
  items.forEach((m, i) => {
    const url = mediaUrl(kind, id, m.file);
    const cell = document.createElement('div');
    cell.className = 'g-thumb';
    if (mediaType(m.file) === 'video') {
      const v = document.createElement('video');
      v.src = url;
      v.muted = true;
      v.preload = 'metadata';
      v.onerror = () => cell.remove(); // missing file → hide, no crash
      cell.appendChild(v);
      const badge = document.createElement('span');
      badge.className = 'g-play';
      badge.textContent = '▶';
      cell.appendChild(badge);
    } else {
      const img = document.createElement('img');
      img.src = url;
      img.alt = m.caption ?? '';
      img.loading = 'lazy';
      img.onerror = () => cell.remove();
      cell.appendChild(img);
    }
    if (m.caption) cell.title = m.caption;
    cell.onclick = () => openLightbox(items, i, kind, id);
    grid.appendChild(cell);
  });
  container.appendChild(grid);
}

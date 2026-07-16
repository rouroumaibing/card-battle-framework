export async function playVideoOverlay({ cardId, loadBlobUrl, skipHintText, onUnderlay }) {
  let url = null, overlay = null;
  let isBlobUrl = false;
  try {
    url = await loadBlobUrl(cardId);
    if (!url) return false;
    isBlobUrl = url.startsWith('blob:');
    overlay = document.createElement('div');
    overlay.className = 'spellfx-layer spellfx-video';
    const video = document.createElement('video');
    video.src = url; video.autoplay = true;
    if (skipHintText) { const h = document.createElement('div'); h.className = 'spellfx-skip'; h.textContent = skipHintText; overlay.appendChild(h); }
    overlay.appendChild(video);
    document.body.appendChild(overlay);
    onUnderlay && onUnderlay();
    try { await video.play(); } catch { video.muted = true; await video.play().catch(() => {}); }
    await new Promise((res) => {
      const done = () => res();
      video.addEventListener('ended', done, { once: true });
      overlay.addEventListener('click', done, { once: true });
      document.addEventListener('keydown', done, { once: true });
    });
    return true;
  } catch { return false; }
  finally { if (overlay) overlay.remove(); if (url && isBlobUrl) URL.revokeObjectURL(url); }
}

// Give OpenSeadragon time to settle before starting the reading interval.
// Some exhibits have sparse pyramids, so missing tiles must not stall a tour.
const viewReady = viewer => {
  if (viewer.isAnimating()) return false;
  const world = viewer.world;
  for (let i = 0; i < world.getItemCount(); i++) {
    const image = world.getItemAt(i);
    if (image.getOpacity() > 0 && !image.getFullyLoaded()) return false;
  }
  return true;
};

export const initAutoplay = (HS, viewer, next) => {
  const controls = HS.el.querySelector('.minerva-playback');
  const toggle = controls.querySelector('button');
  const interval = controls.querySelector('input[type=number]');
  const loop = controls.querySelector('input[type=checkbox]');
  const audio = HS.el.querySelector('.minerva-audioPlayback');
  const atEnd = () => HS.currentCount === HS.totalCount;
  let timer;
  let seconds = interval.valueAsNumber;
  let session;

  const pause = () => {
    clearTimeout(timer);
    session?.abort();
    session = null;
    HS.playing = false;
    toggle.textContent = 'Autoplay';
  };

  const canContinue = () => HS.playing && controls.isConnected &&
    !document.hidden && !HS.edit && !HS.drawing && HS.totalCount > 1 &&
    (!atEnd() || loop.checked);

  const schedule = () => {
    clearTimeout(timer);
    if (!canContinue()) return pause();
    const deadline = performance.now() + 3000;
    const wait = () => {
      if (!canContinue()) return pause();
      if (performance.now() < deadline && !viewReady(viewer)) {
        timer = setTimeout(wait, 100);
        return;
      }
      timer = setTimeout(() => {
        if (!canContinue()) return pause();
        next();
        schedule();
      }, seconds * 1000);
    };
    // Let the viewport and tile loader observe the new waypoint first.
    timer = setTimeout(wait, 100);
  };

  const interrupt = event => {
    if (!controls.contains(event.target)) pause();
  };

  toggle.onclick = () => {
    if (HS.playing) return pause();
    if (HS.edit || HS.drawing || HS.totalCount < 2) return;
    session = new AbortController();
    const { signal } = session;
    // Capture manual input before Minerva or OpenSeadragon handles it.
    for (const type of ['pointerdown', 'click', 'wheel']) {
      HS.el.addEventListener(type, interrupt, { capture: true, signal });
    }
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') pause();
      else if (HS.el.contains(event.target)) interrupt(event);
    }, { signal });
    window.addEventListener('popstate', pause, { signal });
    window.addEventListener('pagehide', pause, { signal });
    document.addEventListener('visibilitychange', pause, { signal });
    audio.pause();
    audio.addEventListener('play', pause, { signal });
    HS.playing = true;
    toggle.textContent = 'Pause';
    if (atEnd()) next();
    schedule();
  };

  interval.onchange = () => {
    if (interval.value) {
      seconds = Math.max(1, Math.min(600, Math.round(interval.valueAsNumber)));
    }
    interval.value = seconds;
    if (HS.playing) schedule();
  };
  loop.onchange = () => {
    if (HS.playing && atEnd() && !loop.checked) pause();
  };
  viewer.addHandler('close', pause);
  viewer.addHandler('before-destroy', pause);
  return pause;
};

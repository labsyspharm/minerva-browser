// Capture the composited tab, including HTML story text, SVG annotations and
// the OpenSeadragon canvas. No server, microphone or camera is involved.
const maxBytes = 500 * 1000 * 1000;

function makeRecorder(stream) {
  const audio = stream.getAudioTracks().length > 0;
  const types = [
    audio ? 'video/mp4;codecs=avc1,mp4a.40.2' : 'video/mp4;codecs=avc1',
    audio ? 'video/webm;codecs=vp8,opus' : 'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4'
  ];
  for (const mimeType of types) {
    if (!MediaRecorder.isTypeSupported(mimeType)) continue;
    try {
      return new MediaRecorder(stream, { mimeType });
    } catch (error) {
      // A supported container may still reject this combination of tracks.
      if (error.name !== 'NotSupportedError') throw error;
    }
  }
  throw new Error('No compatible video encoder');
}

export function initRecording(root, viewer) {
  const open = root.querySelector('.minerva-record');
  const panel = root.querySelector('.minerva-record-panel');
  const settings = panel.querySelector('label');
  const audio = settings.querySelector('input');
  const status = panel.querySelector('[role=status]');
  const action = panel.querySelector('.minerva-record-action');
  const close = panel.querySelector('.minerva-record-close');
  const download = panel.querySelector('a');
  const clock = panel.querySelector('time');
  let stream, recorder, timer, url;
  let disposed = false;

  const release = () => {
    clearInterval(timer);
    clock.hidden = true;
    if (stream) stream.getTracks().forEach(track => {
      track.onended = null;
      track.stop();
    });
    stream = null;
  };

  const discard = () => {
    if (url) URL.revokeObjectURL(url);
    url = null;
    download.removeAttribute('href');
    download.hidden = true;
  };

  const setup = message => {
    status.textContent = message;
    settings.hidden = action.hidden = close.hidden = false;
    action.disabled = !navigator.mediaDevices?.getDisplayMedia ||
      !window.MediaRecorder?.isTypeSupported;
    if (action.disabled) {
      status.textContent = 'Tab recording requires HTTPS or localhost and a browser with tab capture.';
    }
    action.textContent = 'Start recording';
    close.textContent = 'Cancel';
  };

  open.onclick = () => {
    if (!panel.hidden || disposed) return;
    panel.hidden = false;
    setup('Share this Minerva tab only. Visible tab content will be recorded locally.');
    (action.disabled ? close : action).focus();
  };
  close.onclick = () => {
    discard();
    panel.hidden = true;
    open.focus();
  };

  const stop = () => {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    action.disabled = true;
    release();
  };

  action.onclick = async () => {
    if (recorder) return stop();
    action.disabled = true;
    settings.hidden = close.hidden = true;
    status.textContent = 'Choose this tab in the browser picker.';
    try {
      // Only request capture in direct response to Start. The picker hints
      // are optional, so also check the actual selected surface below.
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'browser', frameRate: { ideal: 30 } },
        audio: audio.checked,
        preferCurrentTab: true,
        selfBrowserSurface: 'include',
        surfaceSwitching: 'exclude',
        monitorTypeSurfaces: 'exclude',
        systemAudio: 'exclude'
      });
      if (disposed || !root.isConnected) return release();
      const [video] = stream.getVideoTracks();
      if (video?.getSettings().displaySurface !== 'browser') {
        release();
        return setup('Choose a browser tab. Window and screen capture are disabled.');
      }
      if (window.CropTarget && video.cropTo) {
        // Region Capture is only available when sharing this tab.
        await video.cropTo(await CropTarget.fromElement(root));
      }
      if (disposed || !root.isConnected) return release();
      if (video.readyState === 'ended') throw new Error('Sharing ended');

      const chunks = [];
      let size = 0;
      let failed = false;
      recorder = makeRecorder(stream);
      video.onended = stop;
      recorder.ondataavailable = event => {
        if (disposed || !event.data.size) return;
        chunks.push(event.data);
        size += event.data.size;
        if (size >= maxBytes) stop();
      };
      recorder.onerror = () => {
        failed = true;
        stop();
      };
      recorder.onstop = () => {
        release();
        const format = recorder.mimeType;
        recorder = null;
        if (disposed) return;
        if (failed || !size) return setup('No video saved. Try again with a supported encoder.');
        // Use the encoded data's actual container, not the requested format.
        const type = (chunks[0].type || format).split(';')[0];
        const ext = type === 'video/mp4' ? 'mp4' : 'webm';
        url = URL.createObjectURL(new Blob(chunks, { type }));
        download.href = url;
        download.download = 'minerva-story-' + Date.now() + '.' + ext;
        download.textContent = 'Save ' + ext.toUpperCase();
        download.hidden = close.hidden = false;
        action.hidden = true;
        close.textContent = 'Discard';
        status.textContent = (size >= maxBytes ? 'Size limit reached. ' : '') +
          'Save before closing this tab.';
        download.focus();
      };
      recorder.start(1000);
      const start = performance.now();
      const tick = () => {
        const seconds = Math.floor((performance.now() - start) / 1000);
        clock.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
      };
      tick();
      timer = setInterval(tick, 1000);
      clock.hidden = action.disabled = false;
      status.textContent = stream.getAudioTracks().length ? 'Recording with tab audio' : 'Recording without audio';
      action.textContent = 'Stop recording';
      action.focus();
    } catch (error) {
      release();
      recorder = null;
      if (!disposed) setup(error.name === 'NotAllowedError' ?
        'Sharing canceled or denied. No video saved.' :
        'Cannot record. Share this Minerva tab in a supported browser.');
    }
  };

  const cleanup = () => {
    disposed = true;
    stop();
    discard();
    window.removeEventListener('pagehide', onPageHide);
  };
  const onPageHide = event => {
    if (event.persisted) {
      // Pages restored from the back/forward cache can still save the clip.
      if (recorder) stop();
    } else cleanup();
  };
  viewer.addHandler('before-destroy', cleanup);
  window.addEventListener('pagehide', onPageHide);
}

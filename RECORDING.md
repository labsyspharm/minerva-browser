# Record a Minerva story

Use **Record video** (the red dot in the left toolbar) to save a real-time walkthrough. The recorder captures the visible image, overlays, channel legend, waypoint text and viewer controls. It does not export the original image pixels or editable annotations.

1. Open the viewer over HTTPS or localhost in a desktop browser that supports tab capture. Choose the starting waypoint and arrange the panels you want to show.
2. Select **Record video**. To record narration, check **Include tab audio if shared**. Audio is off by default.
3. Select **Start recording**. Choose **this Minerva tab** in the browser picker. If you want sound, also enable tab audio in the picker. The timer and audio indicator confirm what is being recorded.
4. Move through the story, zoom and change channels. If your build includes **Autoplay**, start it after recording begins.
5. Select **Stop recording** or use the browser's stop-sharing control. Select **Save MP4** or **Save WebM**. Save before closing or reloading the page. **Discard** releases the in-memory copy.

## Format, privacy and limits

- The viewer requests H.264 MP4 first, then tries other supported encoders including WebM. The browser and audio support determine the actual container. For a WebM recording, an optional local conversion is shown below.
- The picker requires permission each time. Window and monitor captures are rejected. Choose the correct tab and keep sensitive content out of view. Where Region Capture is available, the recording is cropped to the viewer. Otherwise it includes the whole selected tab. Other visible overlays and sounds from that tab can be recorded. The recorder never requests microphone or camera access.
- Clips stay in browser memory until saved or discarded. The recorder stops at approximately 500 MB to bound memory use. For long tours, record shorter segments. Embedded viewers may need the host to allow display capture.
- If the browser cannot share tabs or does not report the selected surface type, try a current desktop Chromium browser. If no compatible encoder is available with audio, try again without audio.

```sh
ffmpeg -i minerva-story.webm -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart minerva-story.mp4
```

## Developer verification

Build the viewer with `pnpm install --frozen-lockfile` and `pnpm run build`. Run `python tests/recording.py` with Python Playwright and Chromium installed. Set `CHROMIUM` for a local browser executable and `BUNDLE` to test an alternative webpack output. The test substitutes a generated video stream for the permission picker and uses the browser's encoder and decoder.

For a manual check, load the built bundle in the Minerva Story example, choose the current tab and record two waypoints. Confirm that the saved clip shows the text and tissue changing together. Repeat with tab audio and the browser's stop-sharing control. Also check that canceling the picker leaves the viewer usable.

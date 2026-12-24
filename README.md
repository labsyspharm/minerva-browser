# minerva-browser

## Minerva Repository Structure

### Minerva Story
The GitHub Pages site build is stored at [minerva-story](https://github.com/labsyspharm/minerva-story). The source code for the minified bundle is stored at [minerva-browser](https://github.com/labsyspharm/minerva-browser).

### Minerva Author
The Python Flask server along with automated testing is stored at [minerva-author](https://github.com/labsyspharm/minerva-author). The React UI is stored at [minerva-author-ui](https://github.com/labsyspharm/minerva-author-ui)

## Waypoint autoplay

In the story sidebar, choose **Autoplay** to follow the same sequence as
the right arrow, including the introduction and transitions between stories.
The tour starts paused. It stops at the final waypoint unless **Loop** is
checked. Starting at the end returns to the introduction.

Set **seconds** to a whole number from 1 to 600 (default 5). Changing it
during playback restarts the interval. The viewer waits up to three extra
seconds for movement and visible tiles to settle. This limit lets playback
continue on sparse image pyramids.

**Pause**, Escape, manual navigation, interacting with the image, playing
narration or switching tabs stops playback. Settings apply only to the
current viewer. Editing and single-view exhibits have no playback controls.

### Test playback

Build with `pnpm install --frozen-lockfile` and `pnpm run build`. With
Python Playwright and Chromium installed, run `python tests/autoplay.py`.
Set `CHROMIUM` to use an existing executable. The test runs locally with
an in-memory exhibit and does not require hosted tiles.

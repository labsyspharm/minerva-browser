"""Exercise the built viewer with a synthetic tab and the browser's real encoder."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


BUNDLE = Path(os.environ.get('BUNDLE', Path(__file__).resolve().parents[1] / 'build/bundle.js'))


def check(browser, work):
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/*', lambda route: route.fulfill(
        content_type='text/html', body='<div id="demo" style="position:absolute;inset:0"></div>'))
    page.goto('https://example.test/')
    page.add_script_tag(path=BUNDLE)
    page.evaluate("""async () => {
        const tile = document.createElement('canvas');
        tile.width = tile.height = 256;
        const url = tile.toDataURL('image/jpeg');
        const fetch = window.fetch;
        window.fetch = (input, opts) => fetch(String(input).endsWith('.jpg') ? url : input, opts);
        window.viewer = await MinervaStory.default.build_page({
            id: 'demo', hideWelcome: true,
            exhibit: {
                Header: 'Recording test',
                Images: [{Name:'sample', Description:'Sample', Path:'images', Width:256,
                          Height:256, TileSize:[256,256], MaxLevel:0}],
                Layout: {Grid:[['sample']]}, Stories: [],
                Channels: [{Name:'DNA', Path:'dna', Rendered:true}],
                Groups: [{Name:'Demo', Colors:['ffffff'], Channels:['DNA'], Descriptions:['Demo']}]
            }
        });

        // Replace the permission picker, never capture the actual desktop.
        window.source = 'cancel';
        navigator.mediaDevices.getDisplayMedia = async options => {
            if (source === 'cancel') throw new DOMException('Canceled', 'NotAllowedError');
            const canvas = document.createElement('canvas');
            canvas.width = 320;
            canvas.height = 180;
            const ctx = canvas.getContext('2d');
            let x = 0;
            const paint = () => {
                ctx.fillStyle = 'navy';
                ctx.fillRect(0, 0, 320, 180);
                ctx.fillStyle = 'white';
                ctx.fillRect(x++ % 320, 50, 20, 20);
                if (video.readyState === 'live') requestAnimationFrame(paint);
            };
            window.stream = canvas.captureStream(15);
            const [video] = stream.getVideoTracks();
            video.getSettings = () => ({displaySurface: source});
            if (options.audio) {
                const audio = new AudioContext();
                const output = audio.createMediaStreamDestination();
                const tone = audio.createOscillator();
                tone.connect(output);
                tone.start();
                stream.addTrack(output.stream.getAudioTracks()[0]);
            }
            paint();
            return stream;
        };
    }""")
    panel = page.locator('.minerva-record-panel')
    action = panel.locator('.minerva-record-action')
    save = panel.locator('a')
    launch = page.get_by_role('button', name='Record video', exact=True)

    def released():
        assert page.evaluate("stream.getTracks().every(track => track.readyState === 'ended')")

    launch.click()
    action.click()
    expect(panel).to_contain_text('canceled or denied')
    page.evaluate("source = 'monitor'")
    action.click()
    expect(panel).to_contain_text('Window and screen capture are disabled')
    released()
    page.evaluate("source = 'browser'")
    for audio in (False, True):
        if audio:
            launch.click()
            panel.get_by_role('checkbox').check()
            page.evaluate("""() => {
                const supports = MediaRecorder.isTypeSupported.bind(MediaRecorder);
                MediaRecorder.isTypeSupported = type => type.includes('webm') && supports(type);
            }""")
        action.click()
        expect(action).to_have_text('Stop recording')
        expect(panel).to_contain_text('with tab audio' if audio else 'without audio')
        page.wait_for_timeout(1500)
        if audio:
            page.evaluate("stream.getVideoTracks()[0].dispatchEvent(new Event('ended'))")
        else:
            action.click()
        expect(save).to_be_visible()
        released()
        with page.expect_download() as result:
            save.click()
        filename = result.value.suggested_filename
        dest = work / filename
        result.value.save_as(dest)
        signature = dest.read_bytes()[:12]
        if dest.suffix == '.mp4':
            assert not audio and signature[4:8] == b'ftyp'
        else:
            assert dest.suffix == '.webm' and signature[:4] == bytes.fromhex('1a45dfa3')
        assert save.evaluate("""link => new Promise(resolve => {
            const video = document.createElement('video');
            video.onloadeddata = () => resolve(video.videoWidth === 320 && video.videoHeight === 180);
            video.onerror = () => resolve(false);
            video.src = link.href;
        })""")
        print('Decoded', filename)
        panel.get_by_text('Discard').click()
        assert save.get_attribute('href') is None

    launch.click()
    action.click()
    expect(action).to_have_text('Stop recording')
    page.evaluate('viewer.destroy()')
    released()
    assert not errors, errors


if __name__ == '__main__':
    with sync_playwright() as pw, TemporaryDirectory() as tmp:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                     args=['--enable-unsafe-swiftshader'])
        check(browser, Path(tmp))
        browser.close()

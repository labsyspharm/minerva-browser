"""Browser smoke test for the built viewer. Run with Python Playwright."""
import base64
import os
from pathlib import Path
from time import monotonic

from playwright.sync_api import sync_playwright, expect


BUNDLE = Path(__file__).resolve().parents[1] / 'build' / 'bundle.js'


def exhibit():
    waypoint = dict(Group='Demo', Zoom=1, Pan=[0.5, 0.5], Description='Test',
                    Masks=[], ActiveMasks=[], Arrows=[], Overlays=[])
    return dict(
        Images=[dict(Name='sample', Description='Demo', Path='images',
                     Width=256, Height=256, TileSize=[256, 256], MaxLevel=0)],
        Layout=dict(Grid=[['sample']]), Header='Introduction',
        Channels=[dict(Name='DNA', Path='dna', Rendered=True)],
        Groups=[dict(Name='Demo', Colors=['ffffff'], Channels=['DNA'],
                     Descriptions=['Demo'])],
        Stories=[dict(Name=name, Waypoints=[dict(waypoint, Name=name)])
                 for name in ('First', 'Second')],
    )


def run(browser):
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    tile = base64.b64decode(page.evaluate("""() => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        return canvas.toDataURL('image/jpeg').split(',')[1];
    }"""))

    def serve(route):
        url = route.request.url
        if url.endswith('.jpg'):
            route.fulfill(body=tile, content_type='image/jpeg')
        elif url.startswith('https://example.test/'):
            route.fulfill(content_type='text/html', body=(
                '<div style="position:absolute;inset:0" id="test"></div>'))
        else:
            route.fulfill(body='', content_type='text/css')

    page.route('**/*', serve)
    count = page.locator('.minerva-waypointCount')
    controls = page.locator('.minerva-playback')
    button = controls.locator('button')
    seconds = controls.get_by_role('spinbutton')
    loop = controls.get_by_role('checkbox')

    def load(data):
        page.goto('https://example.test/')
        page.add_script_tag(path=BUNDLE)
        page.evaluate("""exhibit => {
            window.viewer = MinervaStory.default.build_page({
                id: 'test', exhibit, hideWelcome: true
            });
        }""", data)
        page.wait_for_function("() => !!document.querySelector('.minerva-waypointCount').textContent")

    def set_seconds(value):
        seconds.fill(str(value))
        seconds.press('Tab')

    load(exhibit())
    expect(count).to_have_text('1/3')
    expect(button).to_have_text('Autoplay')
    expect(seconds).to_have_value('5')
    set_seconds(601)
    expect(seconds).to_have_value('600')
    button.click()
    start = monotonic()
    set_seconds(0)
    expect(seconds).to_have_value('1')
    expect(count).to_have_text('2/3', timeout=7000)
    assert monotonic() - start >= 1
    assert '#s=1#w=0' in page.url
    button.click()
    page.wait_for_timeout(1400)
    expect(count).to_have_text('2/3')
    button.click()
    expect(count).to_have_text('3/3', timeout=7000)
    expect(button).to_have_text('Autoplay')
    assert '#s=2#w=0' in page.url

    length = page.evaluate('history.length')
    loop.check()
    button.click()
    expect(count).to_have_text('1/3')
    expect(count).to_have_text('3/3', timeout=12000)
    expect(count).to_have_text('1/3', timeout=7000)
    assert page.evaluate('history.length') == length
    page.keyboard.press('Escape')
    expect(button).to_have_text('Autoplay')
    button.click()
    page.locator('.minerva-rightArrow').dispatch_event('click')
    expect(count).to_have_text('2/3')
    expect(button).to_have_text('Autoplay')
    button.click()
    page.mouse.click(650, 350)
    expect(button).to_have_text('Autoplay')
    button.click()
    page.evaluate('async () => (await window.viewer).destroy()')
    expect(button).to_have_text('Autoplay')

    data = exhibit()
    data['Stories'] = []
    load(data)
    expect(controls).to_be_hidden()
    assert not errors, errors
    print('Waypoint playback checks passed')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                     args=['--enable-unsafe-swiftshader'])
        run(browser)
        browser.close()

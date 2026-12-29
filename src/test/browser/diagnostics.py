"""Disposable local Tally only. Exercise Chromium audio input with a fake device."""
import os, uuid
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

port = int(os.environ["TALLY_TEST_PORT"])
assert 0 < port <= 65535
url = f'http://127.0.0.1:{port}'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
        args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'])
    context = browser.new_context(viewport={'width':390, 'height':810})
    page = context.new_page()
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.add_init_script(path=str(Path(__file__).with_name('speech-stub.js')))
    page.goto(url)
    page.evaluate('navigator.serviceWorker.ready.then(() => true)')
    page.wait_for_function('navigator.serviceWorker.controller !== null')
    context.set_offline(True)
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('h1')).to_have_text('Opening your workspace')
    context.set_offline(False)
    page.wait_for_selector('#loginForm, input[type=password]', timeout=25000)
    auth = page.request.post(url+'/api/auth/register', data={
        'email':str(uuid.uuid4())+'@example.org','fullName':'Test User','password':str(uuid.uuid4())})
    assert auth.ok
    page.evaluate('user=>localStorage.setItem("tally.session",JSON.stringify(user))',auth.json())
    # Reproduce a cold account read and select two tabs before it completes.
    page.add_init_script('''
      const realFetch = window.fetch.bind(window);
      const gate = new Promise(resolve => window.releaseAccount = resolve);
      window.fetch = async (path, ...args) => {
        if (path === '/api/finance') await gate;
        return realFetch(path, ...args);
      };
    ''')
    page.goto(url+'/dashboard.html')
    page.click('[data-screen=plan]')
    page.click('[data-screen=assistant]')
    expect(page.locator('#tabs')).to_have_attribute('aria-busy','true')
    page.evaluate('window.releaseAccount()')
    page.click('#checkOpen')
    assert page.evaluate('document.querySelector("#setupChecks").scrollWidth <= innerWidth')
    page.click('#checkMic')
    expect(page.locator('#micResult')).to_contain_text('Audio detected',timeout=13000)
    page.click('#checkSpeech')
    page.evaluate('say("incorrect")')
    expect(page.locator('#speechResult')).to_contain_text('different phrase')
    page.click('#checkSpeech')
    page.evaluate('say("Monthly summary.")')
    expect(page.locator('#speechResult')).to_contain_text('Success')
    page.click('#checkSpeech')
    page.evaluate('mic.onerror({error:"not-allowed"})')
    expect(page.locator('#speechResult')).to_contain_text('Allow microphone')
    page.click('#checkCloud')
    expect(page.locator('#cloudResult')).to_contain_text('OpenAI is off')
    page.evaluate('''() => {
      navigator.mediaDevices.getUserMedia = () => new Promise(resolve => window.resolveMic=resolve);
    }''')
    page.click('#checkMic')
    page.wait_for_function('!!window.resolveMic')
    page.keyboard.press('Escape')
    expect(page.locator('#micResult')).to_have_text('Test stopped.')
    page.evaluate('resolveMic({getTracks:()=>[{stop:()=>window.trackStopped=true}]})')
    page.wait_for_function('window.trackStopped')
    assert not errors,errors
    browser.close()
    print("Offline recovery, audio signal, speech stub, denial, disabled AI and permission cleanup passed.")

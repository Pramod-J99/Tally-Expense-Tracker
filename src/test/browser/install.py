"""Run against a disposable local server. No real accounts, keys or installation."""
from playwright.sync_api import sync_playwright, expect
import os, uuid
port = int(os.environ['TALLY_TEST_PORT'])
base = 'http://127.0.0.1:' + str(port)
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    page = browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(base)
    link = page.locator('link[rel=manifest]').get_attribute('href')
    response=page.request.get(base+link)
    assert response.ok
    data=response.json()
    assert data['start_url']==data['scope']==data['id']=='/'
    assert data['display']=='standalone'
    assert {i['sizes'] for i in data['icons']} >= {'192x192','512x512'}
    for i in data['icons']:
        icon=page.request.get(base+i['src'])
        assert icon.ok and icon.headers['content-type'].startswith('image/png')
        assert page.evaluate("""async i=>{ const x=new Image(); x.src=i.src; await x.decode();
            return x.naturalWidth+'x'+x.naturalHeight===i.sizes; }""", i)
    assert page.evaluate('async ()=> (await navigator.serviceWorker.ready).scope') == base+'/'
    session=page.context.new_cdp_session(page)
    manifest=session.send('Page.getAppManifest')
    assert manifest['url']==base+link and not manifest['errors'],manifest['errors']
    print('Chrome manifest and service worker validated')
    button=page.locator('[data-install-tally]')
    expect(button).to_be_visible()
    page.evaluate("""()=>{
      window.prompts=0;
      const e=new Event('beforeinstallprompt',{cancelable:true});
      e.prompt=async()=>{ window.prompts++; };
      e.userChoice=Promise.resolve({outcome:'dismissed'});
      window.dispatchEvent(e);
    }""")
    button.click()
    assert page.evaluate('prompts')==1
    expect(button).to_be_enabled()
    page.evaluate("window.dispatchEvent(new Event('appinstalled'))")
    expect(button).to_be_hidden()
    iphone=browser.new_page(user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18 Mobile Safari/604.1',viewport={'width':320,'height':700})
    iphone.goto(base)
    iphone.locator('[data-install-tally]').click()
    expect(iphone.locator('#installGuide')).to_contain_text('Safari')
    assert iphone.evaluate("document.body.scrollWidth<=innerWidth")
    iphone.keyboard.press('Escape')
    user=page.request.post(base+'/api/auth/register',data={'fullName':'Test User','email':str(uuid.uuid4())+'@example.org','password':str(uuid.uuid4())})
    assert user.ok
    page.evaluate("s=>localStorage.setItem('tally.session',JSON.stringify(s))",user.json())
    page.goto(base+'/dashboard.html')
    page.click('#openCalc')
    page.get_by_role("button", name="Split bill", exact=True).click()
    page.locator('#billPanel input').nth(0).press_sequentially("100")
    page.locator('#billPanel input').nth(1).fill("3")
    expect(page.locator('#billPanel output')).to_contain_text('33.34')
    page.get_by_role("button", name="Daily plan", exact=True).click()
    for i,v in enumerate(['100','50','3']):
        page.locator('#dailyPanel input').nth(i).fill(v)
    expect(page.locator('#dailyPanel output')).to_contain_text('16.66')
    assert page.evaluate("document.querySelector('#calculator').scrollWidth <= document.querySelector('#calculator').clientWidth")
    page.keyboard.press("Escape")
    page.click('#profile')
    expect(button).to_be_visible()
    assert page.locator('link[rel=manifest]').get_attribute('href')==link
    page.add_init_script("Object.defineProperty(navigator,'standalone',{value:true})")
    page.reload()
    page.click('#profile')
    expect(button).to_be_hidden()
    assert not errors,errors
    browser.close()
    print('Install controls, signed-in settings, mobile help and standalone mode passed')

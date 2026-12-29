"""Google UI contract. Mock the provider and the credential response on loopback only."""
import os, uuid
from playwright.sync_api import sync_playwright, expect

port = int(os.environ['TALLY_TEST_PORT'])
assert 0 < port <= 65535
base = f'http://127.0.0.1:{port}'
client = '123-test.apps.googleusercontent.com'
script = """
window.google = {accounts:{id:{
  initialize(options) {
    if (!options.nonce || options.client_id !== '123-test.apps.googleusercontent.com') throw Error('options');
    window.sendGoogle = options.callback;
  },
  renderButton(el, options) {
    if (options.text !== 'continue_with' || options.width > 400) throw Error('render');
    let b = document.createElement('button');
    b.textContent = 'Continue with Google';
    b.style.width = options.width + 'px';
    b.onclick = () => sendGoogle({credential:'fixture'});
    el.appendChild(b);
  }
}}};
"""
with sync_playwright() as runtime:
    browser = runtime.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    page = browser.new_page(viewport={'width':320,'height':680})
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    auth = page.request.post(base+'/api/auth/register',data={
        'fullName':'Test Account','email':str(uuid.uuid4())+'@example.org','password':str(uuid.uuid4())})
    assert auth.ok
    def handle(route):
        if route.request.method == 'GET':
            return route.fulfill(json={'nonce':'challenge','clientId':client})
        params = route.request.post_data_json
        assert params['credential']=='fixture'
        if 'password' not in params:
            route.fulfill(status=409,json={'message':'Account already exists.'})
        elif params['password']=='incorrect':
            route.fulfill(status=401,json={'message':'Incorrect password.'})
        else:
            route.fulfill(json=auth.json())
    page.route('**/api/auth/google',handle)
    page.route('https://accounts.google.com/gsi/client',lambda r:r.fulfill(content_type='text/javascript',body=script))
    page.goto(base)
    button = page.get_by_role('button', name='Continue with Google')
    expect(button).to_be_visible()
    page.click('#registerTab')
    expect(button).to_be_visible()
    assert page.evaluate('document.body.scrollWidth<=innerWidth')
    button.click()
    expect(page.locator('#linkGoogle')).to_be_visible()
    page.click('#linkCancel')
    expect(page.locator('#linkGoogle')).to_be_hidden()
    page.click('#loginTab')
    button.click()
    page.fill('#linkPassword','incorrect')
    page.click('#linkConfirm')
    expect(page.locator('#linkError')).to_be_visible()
    assert not page.evaluate("localStorage.getItem('tally.session')")
    page.fill('#linkPassword','fixture-ok')
    page.click('#linkConfirm')
    page.wait_for_url('**/dashboard.html')
    expect(page.locator('#count')).to_contain_text('0 expenses',timeout=15000)
    assert 'fixture-ok' not in page.evaluate('JSON.stringify(localStorage)')
    page = browser.new_page()
    page.route('**/api/auth/google',lambda r:r.fulfill(json={'clientId':'','nonce':''}))
    page.goto(base)
    expect(page.locator('#googleAccess')).to_be_hidden()
    expect(page.locator('#authSubmit')).to_be_enabled()
    assert not errors,errors
    print('Google UI, cancel, wrong password, account link, dashboard and email fallback passed')
    browser.close()

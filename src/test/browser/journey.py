"""Use a disposable local database only. Optional local SMTP sink for account recovery."""
import os, uuid, re, datetime, email
from email import policy
from pathlib import Path
from queue import Queue
from playwright.sync_api import sync_playwright, expect

port = int(os.environ['TALLY_TEST_PORT'])
assert 0 < port <= 65535
base = f'http://127.0.0.1:{port}'
inbox = Queue()
class Sink:
    async def handle_DATA(self, server, session, envelope):
        msg = email.message_from_bytes(envelope.content,policy=policy.default)
        inbox.put(msg.get_body(preferencelist=('plain',)).get_content())
        return '250 OK'

def run(browser):
    p = browser.new_page(viewport={'width':1280,'height':880},accept_downloads=True)
    errors = []
    p.on('pageerror',lambda e: errors.append(str(e)))
    address = str(uuid.uuid4())+'@example.org'
    pw = str(uuid.uuid4())
    p.goto(base)
    p.click('#registerTab')
    p.fill('#fullName','Demo Account')
    p.fill('#email',address)
    p.fill('#password',pw)
    p.click('#authSubmit')
    expect(p.locator('#count')).to_have_text('0 expenses',timeout=20000)
    p.click('#logout')
    p.wait_for_selector('#email')
    p.fill('#email',address)
    if os.getenv('TALLY_TEST_SMTP'):
        p.click('#forgot')
        p.click('#requestCode')
        expect(p.locator('#otp')).to_be_visible(timeout=15000)
        otp = re.search(r'\b[0-9]{6}\b',inbox.get(timeout=5)).group()
        pw = str(uuid.uuid4())
        p.fill('#otp',otp)
        p.fill('#fresh',pw)
        p.click('#requestCode')
        expect(p.locator('#authCaption')).to_contain_text('Password changed')
        print('Password reset through local SMTP passed')
    p.fill('#password',pw)
    p.click('#authSubmit')
    expect(p.locator('#add')).to_be_enabled(timeout=20000)
    p.click('#profile')
    p.select_option('#unit','INR')
    p.click('#manageSave')
    expect(p.locator('#currency')).to_have_text('INR')
    p.click('#add')
    p.fill('#title','Train ticket')
    p.fill('#amount','250')
    p.click('#newLabel')
    p.fill('#labelName','Work travel')
    p.click('#manageSave')
    expect(p.locator('#category')).to_have_value(':Work travel')
    p.click('#save')
    expect(p.locator('#total')).to_contain_text('250.00')
    p.click('button[aria-label="Edit Train ticket"]')
    p.fill('#amount','275.75')
    p.click('#save')
    expect(p.locator('#total')).to_contain_text('275.75')
    p.click('#legend button')
    expect(p.locator('#filterText')).to_contain_text('Work travel')
    p.fill('#search','unmatched expense')
    expect(p.locator('#empty')).to_be_visible()
    p.click('#clearFilters')
    expect(p.locator('#count')).to_have_text('1 expense')
    expect(p.locator('#search')).to_have_value('')
    p.click('#dateMenu summary')
    p.fill('#startDate','2026-05-20')
    p.fill('#endDate','2026-05-01')
    p.click('#dateForm button')
    assert not p.locator('#endDate').evaluate('el=>el.validity.valid')
    p.click('[data-period=all]')
    for ext,magic in [('pdf',b'%PDF'),('xlsx',b'PK')]:
        with p.expect_download(timeout=25000) as download:
            p.click('#'+ext)
        f = download.value
        assert f.suggested_filename.endswith('.'+ext)
        assert f.path().read_bytes().startswith(magic)
    print('Sign up, login, settings, expense create/edit, labels, filters and both exports passed')
    p.click('[data-screen=plan]')
    p.click('#income')
    p.fill('#source','Salary')
    p.fill('#value','45000')
    p.click('#manageSave')
    expect(p.locator('#earnings')).to_contain_text('45,000')
    p.click('#setBudget')
    p.fill('#value','150')
    p.click('#manageSave')
    expect(p.locator('#budgetStatus')).to_contain_text('over budget')
    p.click('#repeat')
    p.fill('#source','Gym')
    p.fill('#value','450')
    p.fill('#due',(datetime.date.today()-datetime.timedelta(days=1)).isoformat())
    p.click('#manageSave')
    expect(p.locator('#subscriptions')).to_contain_text('Gym')
    p.on('dialog',lambda d:d.accept())
    p.click('#subscriptions button')
    expect(p.locator('#subscriptions')).to_contain_text('No monthly rules')
    p.click('[data-screen=trends]')
    for interval in ['monthly','yearly','daily']:
        p.select_option('#interval',interval)
        expect(p.locator('#chart .bar').first).to_be_visible()
    p.click('[data-screen=overview]')
    p.click('button[aria-label="Delete Train ticket"]')
    p.click('#confirmDelete')
    expect(p.locator('#rows')).not_to_contain_text('Train ticket')
    expect(p.locator('#rows')).to_contain_text('Gym')
    p.click('#theme')
    p.reload()
    expect(p.locator('html')).to_have_attribute('data-bs-theme','dark')
    expect(p.locator('#count')).to_have_text('1 expense')
    p.route('**/api/finance',lambda r:r.fulfill(status=503,content_type='application/json',body='{"message":"Test outage"}'),times=1)
    p.click('[data-screen=plan]')
    p.click('#setBudget')
    p.fill('#value','3000')
    p.click('#manageSave')
    expect(p.locator('#retry')).to_be_visible()
    expect(p.locator('#highest')).to_have_text('')
    p.click('#retry')
    expect(p.locator('#budgetStatus')).to_contain_text('3,000')
    p.click('[data-screen=overview]')
    expect(p.locator('#rows')).to_contain_text('Gym')
    assert not errors, errors
    print('Income, budget, recurrence, trends, deletion, dark mode and failed refresh recovery passed')

sink = None
if os.getenv('TALLY_TEST_SMTP'):
    from aiosmtpd.controller import Controller
    sink = Controller(Sink(),hostname='127.0.0.1',port=int(os.environ['TALLY_TEST_SMTP']))
    sink.start()
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        run(browser)
        browser.close()
finally:
    if sink: sink.stop()

"""Run only against a disposable, local Tally database. Creates synthetic financial data."""
import os
port = int(os.environ["TALLY_TEST_PORT"])
assert 0 < port <= 65535
import uuid, datetime
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as runtime:
    browser=runtime.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),headless=True,args=['--disable-gpu','--no-first-run','--disable-background-networking','--disable-component-update','--disk-cache-size=1000000'])
    url=f"http://127.0.0.1:{port}"
    page=browser.new_page(timezone_id='Asia/Kolkata',viewport={'width':1320,'height':930})
    page.set_default_timeout(35000)
    errors=[]
    page.on('pageerror',lambda err: (print(err),errors.append(str(err))))
    page.on('console',lambda msg:print(msg.type,msg.text[:150]) if msg.type=='error' else None)
    api=page.request
    data=api.post(url+'/api/auth/register',data={'email':str(uuid.uuid4())+'@example.org','fullName':'Maya Sharma','password':str(uuid.uuid4())}).json()
    headers={'Authorization':'Bearer '+data['token']}
    assert api.put(url+'/api/finance/profile',headers=headers,data={'fullName':'Maya Sharma','currency':'INR'}).ok
    as_of=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5,minutes=30))).date()
    today=as_of.replace(day=1)
    for c,t,n,d in [('FOOD','Groceries',2650.50,today),('FOOD','Lunch',350,today),('TRANSPORT','Uber',980,today),('SHOPPING','Books',1320,today),('FOOD','Coffee',825,today-datetime.timedelta(days=1))]:
        assert api.post(url+'/api/expenses',headers=headers,data={'title':t,'amount':n,'category':c,'expenseDate':str(d)}).ok
    assert api.post(url+'/api/finance/entries',headers=headers,data={'title':'Salary','amount':30000,'date':str(today)}).ok
    page.add_init_script(path=str(Path(__file__).with_name('speech-stub.js')))
    for i in range(4):
        assert api.post(url+"/api/expenses",headers=headers,data={"title":"Corner Store","category":"SHOPPING","expenseDate":str(as_of),"amount":45}).ok
    page.goto(url)
    page.evaluate('a=>localStorage.setItem("tally.session",JSON.stringify(a))',data)
    page.goto(url+'/dashboard.html')
    expect(page.locator('#count')).to_have_text('9 expenses')
    requests=[]
    page.on('request',lambda r: requests.append(r.url.split('/api/')[-1]) if '/api/' in r.url else None)
    page.click('#next')
    expect(page.locator('#prev')).to_be_enabled()
    print("next page",requests,flush=True)
    assert len(requests)==1
    page.click('[data-screen=assistant]')
    expect(page.locator('#pulseGrid')).to_contain_text('Spent in 7 days')
    expect(page.locator('#askSend')).to_be_enabled()
    requests.clear()
    for message in ['weekly report','forecast','subscriptions']:
        page.fill('#askText',message)
        page.click('#askSend')
        expect(page.locator('.ask-bubble').last).to_have_text(message)
    print("follow-ups",requests,flush=True)
    assert requests==[]
    sel=page.locator
    def ask(text,expected):
        page.fill('#askText',text)
        page.click('#askSend')
        expect(sel('.ask-bubble').last).to_have_text(text)
        expect(sel('.ask-turn').last).to_contain_text(expected)
        print(text,sel('.ask-turn').last.inner_text()[-180:])
    ask('weekly report','last seven days')
    ask('Why?', 'Shopping rose by')
    ask('What if I cut food by 20%?', '₹600.10')
    if os.getenv('TALLY_SCREENSHOT'):
        page.screenshot(path=os.environ['TALLY_SCREENSHOT'],full_page=True)
    ask('What about 10%?', '₹300.05')
    ask('Show those purchases','Groceries')
    page.fill('#askText','Can I spend 500 dollars?')
    page.click('#askSend')
    expect(sel('#askError')).to_contain_text('profile currency')
    page.click('#voiceOpen')
    page.click('#voiceStart')
    expect(sel('#voiceDialog')).to_have_attribute('data-mode','listening')
    page.evaluate('say("Cut shopping by twenty percent")')
    expect(sel('#voiceDialog')).to_have_attribute('data-mode','speaking')
    print('Voice scenario',sel('#voiceReply').inner_text())
    expect(sel('#voiceReply')).to_contain_text('Potential savings')
    page.click('#voiceEnd')
    page.click('[data-screen=overview]')
    page.click('#add')
    page.fill('#title','Corner Store')
    expect(sel('#categoryTip')).to_contain_text('Used 4 times')
    expect(sel('#category')).to_have_value('')
    page.click('#categoryTip')
    expect(sel('#category')).to_have_value('SHOPPING')
    page.keyboard.press('Escape')
    assert api.get(url+'/api/expenses',headers=headers).json()['totalElements']==9
    assert not api.get(url+'/api/finance',headers=headers).json()['budgets']
    assert not errors
    print("PASS")
    browser.close()

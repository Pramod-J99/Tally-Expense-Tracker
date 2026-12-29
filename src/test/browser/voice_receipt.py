"""Scripted recognition and real receipt OCR against a disposable local database."""
import uuid, os, datetime
from pathlib import Path
port=int(os.environ['TALLY_TEST_PORT'])
assert 0 < port <= 65535
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as runtime:
    browser=runtime.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    url=f"http://127.0.0.1:{port}"
    page=browser.new_page(viewport={'width':1320,'height':930})
    page.set_default_timeout(35000)
    errors=[]
    page.on('pageerror',lambda err: (print(err),errors.append(str(err))))
    page.on('console',lambda msg:print(msg.type,msg.text[:150]) if msg.type=='error' else None)
    api=page.request
    data=api.post(url+'/api/auth/register',data={'email':str(uuid.uuid4())+'@example.org','fullName':'Maya Sharma','password':'Test-local-account'}).json()
    headers={'Authorization':'Bearer '+data['token']}
    assert api.put(url+'/api/finance/profile',headers=headers,data={'fullName':'Maya Sharma','currency':'INR'}).ok
    today=datetime.date.today().replace(day=1)
    month=str(today)[:7]
    for c,t,n,d in [('FOOD','Groceries',2650.50,today),('FOOD','Lunch',350,today),('TRANSPORT','Uber',980,today),('SHOPPING','Books',1320,today),('FOOD','Coffee',825,today-datetime.timedelta(days=1))]:
        assert api.post(url+'/api/expenses',headers=headers,data={'title':t,'amount':n,'category':c,'expenseDate':str(d)}).ok
    assert api.post(url+'/api/finance/entries',headers=headers,data={'title':'Salary','amount':30000,'date':str(today)}).ok
    page.add_init_script(path=str(Path(__file__).with_name('speech-stub.js')))
    page.goto(url)
    page.evaluate('a=>localStorage.setItem("tally.session",JSON.stringify(a))',data)
    page.goto(url+'/dashboard.html')
    sel=page.locator
    expect(sel('#count')).to_have_text('5 expenses',timeout=35000)
    page.click('[data-screen=assistant]')
    expect(sel('#askAnswer')).to_contain_text('Food')
    def state(s):
        expect(sel('#voiceDialog')).to_have_attribute('data-mode',s,timeout=6000)
    def say(s,expected):
        state('listening')
        page.evaluate('s=>say(s)',s)
        state('speaking')
        expect(sel('#voiceReply')).to_contain_text(expected)
        print(s,sel('#voiceReply').text_content())
    def finish():
        page.evaluate('finish()')
    expect(sel('#pulseGrid')).to_contain_text('Spent in 7 days')
    def count():
        return len(api.get(url+'/api/expenses',headers=headers).json()['content'])
    page.click('#goalOpen')
    page.fill('#targetName','New laptop')
    page.fill('#targetCost','60000')
    page.fill('#targetSaved','10000')
    page.fill('#targetMonthly','5000')
    expect(sel('#targetEstimate')).to_contain_text('10 months')
    page.click('#targetForm button[type=submit]')
    expect(sel('#pulseGrid')).to_contain_text('10 months')
    page.click('#voiceOpen')
    page.click('#voiceStart')
    say('Today I spent 250 rupees on biryani and 100 on petrol','confirm save')
    assert count()==5
    page.click('#voiceInterrupt')
    say('change item two to 125','125.00')
    assert count()==5
    finish()
    say('Confirm save','Saved 2')
    assert count()==7
    finish()
    say('I spent 120 on coffee','confirm save')
    finish()
    say('cancel','cancelled')
    assert count()==7
    page.click('#voiceEnd')
    page.click('#voiceOpen')
    page.select_option('#voiceLang','te-IN')
    page.click('#voiceStart')
    say('ఈ నెల ఎంత ఖర్చు చేశాను','ఖర్చు')
    finish()
    say('ఈ వారం ఎంత ఖర్చు','ఏడు')
    page.click('#voiceEnd')
    page.click('#voiceOpen')
    page.select_option('#voiceLang','hi-IN')
    page.click('#voiceStart')
    say('इस महीने कितना खर्च किया','खर्च')
    finish()
    state('listening')
    page.evaluate("say('ट्रेंड्स खोलो')")
    expect(sel('#trends')).to_be_visible()
    page.click('[data-screen=assistant]')
    page.fill('#askText','Spent 90 on tea')
    page.click('#askSend')
    expect(sel('.draft-actions')).to_be_visible()
    page.click('.draft-actions .action')
    expect(sel('.ask-turn').last).to_contain_text('Saved 1')
    assert count()==8
    page.click('#clearChat')
    expect(sel('#askAnswer')).to_contain_text('Food')
    for w in [800,390,320]:
        page.set_viewport_size({'width':w,'height':800})
        assert page.evaluate('document.body.scrollWidth<=innerWidth'),w
    page.click('#scanOpen')
    page.set_input_files('#receiptFile',str(Path(__file__).with_name('receipt.png')))
    page.click('#scanNow')
    expect(sel('#editor')).to_be_visible(timeout=20000)
    print('Receipt:',sel('#title').input_value(),sel('#amount').input_value())
    assert float(sel('#amount').input_value())==235.50
    page.keyboard.press('Escape')
    assert count()==8
    assert not errors,errors
    print('PASS')
    browser.close()

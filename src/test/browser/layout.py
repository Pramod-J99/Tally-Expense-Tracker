"""Exercise supported layouts with fabricated expenses against a disposable local app."""
import datetime, os, uuid
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

port=int(os.environ['TALLY_TEST_PORT'])
assert 0 < port <= 65535
url=f'http://127.0.0.1:{port}'
output=os.getenv('TALLY_SCREENSHOTS')
def capture(name):
    if output:
        path=Path(output)/f'{name}.png'
        path.parent.mkdir(exist_ok=True,parents=True)
        page.screenshot(path=path,full_page=name!='mobile',animations='disabled')

with sync_playwright() as runtime:
    browser=runtime.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    page=browser.new_page(timezone_id='Asia/Kolkata',viewport={'width':1366,'height':865},reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    api=page.request
    data=api.post(url+'/api/auth/register',data={'email':str(uuid.uuid4())+'@example.org','fullName':'Maya Sharma','password':str(uuid.uuid4())}).json()
    headers={'Authorization':'Bearer '+data['token']}
    def write(path,body,method='post'):
        res=getattr(api,method)(url+'/api/'+path,headers=headers,data=body)
        assert res.ok,(path,res.status)
    write('finance/profile',{'fullName':'Maya Sharma','currency':'INR'},'put')
    today=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5,minutes=30))).date()
    entries=[('Lunch at Olive','FOOD',425),('City metro','TRANSPORT',80),('Running shoes','SHOPPING',2450),('Fresh vegetables','FOOD',384),('Pharmacy','HEALTHCARE',530),('Electricity bill','UTILITIES',1220),('Weekly groceries','FOOD',1625),('Cinema tickets','ENTERTAINMENT',480),('Fuel','TRANSPORT',650)]
    for i,(name,cat,amount) in reversed(list(enumerate(entries))):
        write('expenses',{'title':name,'amount':amount,'category':cat,'expenseDate':str(today-datetime.timedelta(days=i))})
    write('finance/entries',{'title':'Salary','date':str(today.replace(day=1)),'amount':38000})
    write('finance/budget',{'month':str(today)[:7],'amount':16500},'put')
    page.goto(url)
    page.evaluate('document.fonts.ready')
    capture('sign-in')
    page.evaluate('a=>localStorage.setItem("tally.session",JSON.stringify(a))',data)
    page.goto(url+'/dashboard.html')
    expect(page.locator('#count')).to_have_text('9 expenses',timeout=25000)
    page.evaluate('document.fonts.ready')
    capture('dashboard')
    page.click('#theme')
    capture('dark')
    page.click('#theme')
    for tab in ['overview','plan','trends','assistant']:
        page.click('[data-screen='+tab+']')
        expect(page.locator('#'+tab)).to_be_visible()
        if tab=='assistant':
            expect(page.locator('#pulseGrid')).to_contain_text('Spent in 7 days',timeout=15000)
            expect(page.locator('#askSend')).to_be_enabled()
        if tab=='plan': capture('monthly-plan')
        if tab=='assistant': capture('assistant')
        for w in (320,360,390,600,768,801,921,1024,1150,1280):
            page.set_viewport_size({'width':w,'height':820})
            page.evaluate('new Promise(resolve=>requestAnimationFrame(()=>resolve(true)))')
            if w==390 and tab=='overview': capture('mobile')
            assert page.evaluate('document.body.scrollWidth<=innerWidth'),(tab,w)
            for b in page.locator('#tabs button').all():
                if w<=800:
                    assert b.locator("svg").is_visible() and b.bounding_box()["height"] >= 44,(tab,w)
                assert b.evaluate('el=>el.scrollWidth<=el.clientWidth+1'),(tab,w,b.inner_text())
        print(tab,'10 widths passed')
    assert not errors,errors
    browser.close()

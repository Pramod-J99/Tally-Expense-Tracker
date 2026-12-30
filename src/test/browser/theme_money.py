"""Dark tabs, financial conversation and calculator against disposable local data."""
import os, uuid, re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

port=int(os.environ['TALLY_TEST_PORT'])
assert 0 < port <= 65535
base=f'http://127.0.0.1:{port}'
out=os.getenv('TALLY_SCREENSHOTS')
def capture(name):
    if out:
        dest=Path(out)/(name+'.png')
        dest.parent.mkdir(parents=True,exist_ok=True)
        page.screenshot(path=dest,animations='disabled')

def luminance(rgb):
    channels=[int(n)/255 for n in re.findall(r'\d+',rgb)[:3]]
    return sum(w*(x/12.92 if x<=0.04045 else ((x+0.055)/1.055)**2.4)
               for w,x in zip([.2126,.7152,.0722],channels))

def contrast(loc):
    colors=loc.evaluate("""el=>{
      const color=getComputedStyle(el).color;
      while(el && getComputedStyle(el).backgroundColor==='rgba(0, 0, 0, 0)') el=el.parentElement;
      return [color,getComputedStyle(el).backgroundColor];
    }""")
    a,b=sorted(map(luminance,colors))
    assert (b+.05)/(a+.05)>=4.5, (loc,colors)
    return b if a>.5 else a

with sync_playwright() as runtime:
    browser=runtime.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    page=browser.new_page(viewport={'width':1350,'height':930},reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    api=page.request
    auth=api.post(base+'/api/auth/register',data={'email':str(uuid.uuid4())+'@example.org','password':str(uuid.uuid4()),'fullName':'Maya Sharma'}).json()
    headers={'Authorization':'Bearer '+auth['token']}
    page.goto(base)
    day=page.evaluate('dateValue(new Date())')
    assert api.post(base+'/api/expenses',headers=headers,data={'title':'Train','amount':4000,'category':'TRANSPORT','expenseDate':day}).ok
    page.evaluate('data=>localStorage.setItem("tally.session", JSON.stringify(data))',auth)
    page.goto(base+'/dashboard.html')
    loc=page.locator
    expect(loc('#count')).to_have_text('1 expense',timeout=20000)
    for theme in ['light','dark']:
        if theme=='dark': page.click('#theme')
        for button in loc('#tabs button').all():
            button.hover()
            contrast(button)
        page.locator('#theme').hover()
        contrast(loc('#theme'))
        page.click('#openCalc')
        expect(loc('#calculator')).to_be_visible()
        page.keyboard.type('1200/3+10%')
        expect(loc('#calcResult')).to_contain_text('440.00')
        if theme=='dark': capture('calculator-dark')
        page.click('#useAmount')
        expect(loc('#amount')).to_have_value('440.00')
        page.fill('#title','Bill split')
        page.click('#calculateAmount')
        page.keyboard.type('/0')
        expect(loc('#calcResult')).to_contain_text('zero')
        expect(loc('#useAmount')).to_be_disabled()
        page.keyboard.press('Escape')
        expect(loc('#amount')).to_have_value('440.00')
        page.click('#calculateAmount')
        page.locator('[data-key="/"]').click()
        page.locator('[data-key="2"]').click()
        page.locator('[data-key="="]').click()
        page.click('#useAmount')
        expect(loc('#amount')).to_have_value('220.00')
        expect(loc('#title')).to_have_value('Bill split')
        page.keyboard.press('Escape')
        expect(loc('#count')).to_have_text('1 expense')
    assert luminance(page.evaluate('getComputedStyle(document.body).backgroundColor'))<.06
    print('Theme contrast, keyboard and tap calculations, cancel and draft checks passed')
    page.click('[data-screen=assistant]')
    expect(loc('#askSend')).to_be_enabled(timeout=15000)
    def ask(q,expected):
        page.fill('#askText',q)
        page.click('#askSend')
        expect(loc('.ask-bubble').last).to_have_text(q)
        expect(loc('.ask-turn').last).to_contain_text(expected,timeout=12000)
    ask('can i borrow some money','can’t lend')
    expect(loc('.ask-turn').last).to_contain_text('No income')
    ask('what can u do','What I can help with')
    page.locator('[data-screen=plan]').hover()
    for sel in ['#askText','.chat-info','#chatSuggestions button','.chat-tools button','#goalForm p']:
        contrast(loc(sel).first)
    loc('#askForm').scroll_into_view_if_needed()
    capture('assistant-dark')
    ask('Why is my balance negative?','4,000.00')
    ask('How much did I spend on transport today?','4,000.00')
    ask('What about yesterday?','No matching expenses')
    ask('How many purchases?','1 purchase')
    ask('EMI 10000 at 12% for 12 months','888.49')
    ask('What about 24 months?','470.73')
    ask('What is my savings rate?','recorded income')
    ask('What are the planets?','narrow that down')
    page.click('[data-screen=overview]')
    for width in [320,390,680,710,900]:
        page.set_viewport_size({'width':width,'height':700})
        assert page.evaluate('document.body.scrollWidth<=innerWidth'),width
        page.click('#openCalc')
        assert loc('#calculator').evaluate('el=>el.scrollWidth<=el.clientWidth'),width
        page.keyboard.press('Escape')
    assert api.get(base+'/api/expenses/summary',headers=headers).json()['count']==1
    assert not errors,errors
    print('Dark mode, local answers, follow-ups, calculator layouts and no extra writes passed')
    browser.close()

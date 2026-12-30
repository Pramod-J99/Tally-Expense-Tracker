"""Exercise local intent inference plus simulated device and cloud transports. No real credentials."""
import os, uuid
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

base='http://127.0.0.1:'+str(int(os.environ['TALLY_TEST_PORT']))
out=os.environ.get('TALLY_SCREENSHOTS')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    page=browser.new_page(viewport={'width':1360,'height':930},reduced_motion='reduce')
    loc=page.locator
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    api=page.request
    session=api.post(base+'/api/auth/register',data={'fullName':'Test User','email':str(uuid.uuid4())+'@example.org','password':str(uuid.uuid4())}).json()
    headers={'Authorization':'Bearer '+session['token']}
    page.goto(base)
    page.evaluate('s=>localStorage.setItem("tally.session",JSON.stringify(s))',session)
    date=page.evaluate('dateValue(new Date())')
    assert api.post(base+'/api/expenses',headers=headers,data={'amount':4000,'category':'TRANSPORT','expenseDate':date,'title':'Do not share this trip'}).ok
    def start():
        page.goto(base+'/dashboard.html')
        page.click('[data-screen=assistant]')
        expect(loc('#askSend')).to_be_enabled()
    def ask(text,part):
        page.fill('#askText',text)
        page.click('#askSend')
        expect(loc('.ask-bubble').last).to_have_text(text)
        expect(loc('.ask-turn').last).to_contain_text(part,timeout=10000)
        expect(loc('#askSend')).to_be_enabled()
    def capture(name):
        if out: page.screenshot(path=Path(out)/(name+'.png'),animations='disabled')
    start()
    page.click('#theme')
    ask('i want to spend 6000','10,000.00')
    ask('i want ro send 59932','63,932.00')
    expect(loc('.ask-turn').last).to_contain_text('No transfer was made')
    ask('I meant spending','No income')
    ask('30000','short by')
    ask('what about 6k instead','20,000.00')
    ask('save 5000','15,000.00')
    loc('#askForm').scroll_into_view_if_needed()
    capture('decision')
    ask('Show the math','income less')
    ask('How long to save up?', 'each month')
    ask('1750','4 months')
    ask('I earn 30000 and want to buy a laptop for 50k and save 5000','29,000.00')
    ask('my salary is late','essentials')
    ask('3000','Covering the gap')
    ask('how should i build my emergency fund','buffer')
    ask('12000','72,000.00')
    page.click('#coachOpen')
    expect(loc('#chooseCloud')).to_be_disabled()
    capture('modes')
    page.keyboard.press('Escape')
    page.set_viewport_size({'width':345,'height':730})
    page.click('#coachOpen')
    assert page.evaluate('document.querySelector("#coachPicker").scrollWidth<=document.querySelector("#coachPicker").clientWidth')
    page.keyboard.press('Escape')
    page.set_viewport_size({'width':1360,'height':930})
    page.add_init_script("""Object.defineProperty(window,'LanguageModel',{value:{
      availability:async()=> 'available',create:async()=>({destroy(){},clone:async()=>({
      prompt:async s=>{window.lastPrompt=JSON.parse(s);return "Compare two options."},destroy(){}})})}})""")
    calls=[]
    def fake(route):
        calls.append(route.request.post_data_json)
        route.fulfill(json={'status':'ready','reply':'<b>Keep essentials first.</b>'})
    def flags(route):
        if route.request.method=='GET': route.fulfill(json={'cloud':True})
        else: route.continue_()
    page.route('**/api/finance/assistant',flags)
    page.route('**/api/finance/assistant/conversation',fake)
    start()
    page.click('#coachOpen')
    page.click('#chooseDevice')
    ask('My family has two unexpected bills','Compare two options.')
    ask('Which one comes first?','Compare two options.')
    prompt=page.evaluate('lastPrompt')
    assert len(prompt['history'])==1 and prompt['totals']['spent']==4000
    assert 'trip' not in str(prompt) and not calls
    page.click('#coachOpen')
    page.click('#chooseCloud')
    for i in range(5):
        ask('How can I handle irregular pay '+str(i)+'?', 'Keep essentials first.')
        assert len(calls[-1]['history'])==min(i,3)
        assert calls[-1]['consent'] and set(calls[-1])=={'question','month','consent','history'}
        assert loc('.coach-reply b').count()==0
    page.fill('#askText','my OTP is 654321')
    page.click('#askSend')
    expect(loc('#askError')).to_be_visible()
    assert len(calls)==5
    page.click('#clearChat')
    ask('Can you compare two choices?','Keep essentials first.')
    assert not calls[-1]['history']
    assert api.get(base+'/api/expenses/summary',headers=headers).json()['count']==1
    assert not errors,errors
    browser.close()
    print('Real local planning, simulated model history, privacy, isolation and read-only checks passed.')

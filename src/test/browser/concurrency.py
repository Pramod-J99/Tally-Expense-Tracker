"""Run only against a disposable, local Tally database. Creates synthetic financial data."""
import os
port = int(os.environ["TALLY_TEST_PORT"])
assert 0 < port <= 65535
from concurrent.futures import ThreadPoolExecutor
import urllib.request,json,uuid,datetime,time
url=f'http://127.0.0.1:{port}/api/'
headers={'Content-Type':'application/json'}
def call(path,body=None):
    req=urllib.request.Request(url+path,headers=headers,data=json.dumps(body).encode() if body else None)
    with urllib.request.urlopen(req,timeout=20) as r:
        return json.load(r)
user=call('auth/register',{'fullName':'Test In Parallel','email':str(uuid.uuid4())+'@example.org','password':str(uuid.uuid4())})
headers['Authorization']='Bearer '+user['token']
today=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5,minutes=30))).date().isoformat()
one={'title':'Repeat','amount':45.50,'category':'SHOPPING','expenseDate':today}
path='finance/assistant/reviewed-expenses'
review={'reviewId':str(uuid.uuid4()),'confirmed':True,'currency':'INR','items':[one]}
with ThreadPoolExecutor(max_workers=8) as pool:
    results=list(pool.map(lambda _:call(path,review),range(16)))
    assert sum(r['replay'] for r in results)==15
    assert call('expenses')['totalElements']==1
    print("16 concurrent submissions, 1 expense, 15 replay responses")
    def save(i):
        return call(path,dict(review,reviewId=str(uuid.uuid4()),items=[one]*5))
    results=list(pool.map(save,range(40)))
    assert all(not r['replay'] and r['count']==5 for r in results)
    assert call('expenses')['totalElements']==201
    def ask(i):
        report=call('finance/assistant/checkup')
        assert report['week']==9145.50 and report['drivers'][0]['count']==201
        whatif=call('finance/assistant',{'question':'Category breakdown','month':today[:7],'focus':'Shopping','percent':20})
        assert whatif['simulation']['saving']==1829.10
    list(pool.map(ask,range(30)))
    assert call('finance/assistant/patterns')[0]['matches']==200
    print("40 more unique batches saved, 60 parallel report/scenario reads agreed. Latest-200 history limit verified")

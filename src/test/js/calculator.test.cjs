const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const cents=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../main/resources/static/assets/calculator.js'),'utf8')+'\ncalculateCents');
for (const [expr,result] of Object.entries({
  '0.1+0.2':30,'100/3':3333,'100/3*3':10000,'1200+10%':132000,'800-25%':60000,
  '123*5%':615,'10+2*5':2000,'-2*3':-600,'1.005':101,'0-1.005':-101,
  '500/4+30':15500,'9999999999.99':999999999999
})) assert.equal(cents(expr),result,expr);
for (const expr of ['100/0','1+','1.2.3','2**3','2+x','1e3','9999999999.99+1','1'.repeat(81)])
  assert.throws(()=>cents(expr),expr);
assert.equal(cents('1'+'+1%'.repeat(26)),130);
console.log('Calculator precision, percentages, bills and invalid inputs passed.');
const plan=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../main/resources/static/assets/calculator.js'),'utf8')+'\nplanAmount');
const cash=n=>n.toFixed(2);
assert.equal(plan(0,'100','3','',cash),'1 × 33.34 and 2 × 33.33 · Total 100.00');
assert.equal(plan(0,'0.05','1','10',cash),'0.06 each · Total 0.06');
assert.equal(plan(1,'100','50','3',cash),'16.66 per day · 50.00 left');
assert.equal(plan(1,'0','100','7',cash),'Over budget by 100.00');
assert.match(plan(0,'10','0','100',cash),/positive/);
assert.match(plan(1,'10','4','0',cash),/366/);
assert.match(plan(0,'10','4','101',cash),/positive/);

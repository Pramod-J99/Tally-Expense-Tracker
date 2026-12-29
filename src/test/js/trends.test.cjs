const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../../main/resources/static/assets/finance.js'),'utf8');
const indexSpending=vm.runInNewContext(src+'\nindexSpending');
const history=Array.from({length:3650},(_,i)=>({
  date:new Date(Date.UTC(2016,0,i+1)).toISOString().slice(0,10),
  amount:(i%70+1)/100
}));
const index=indexSpending(history);
for(const prefix of ['2016','2016-02','2016-02-29','2021','2024-12','2030']){
  const expected=history.filter(row=>row.date.startsWith(prefix)).reduce((a,d)=>a+Math.round(d.amount*100),0);
  assert.equal(index.get(prefix)||0,expected);
}
assert.equal(indexSpending([]).size,0);
console.log('Trend totals match daily, monthly and yearly reference sums, including leap day.');

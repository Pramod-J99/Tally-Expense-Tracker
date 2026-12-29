// Optional local regression checks. No dependencies or active Tally account required.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const code = fs.readFileSync(path.join(__dirname,'../../main/resources/static/assets/conversation.js'),'utf8');
const route = vm.runInNewContext(code+'\nconversationIntent');
const intent = (q,context={}) => route(q,context,['Food','Transport','Pet supplies','Other']);
const food = {focus:'Food'};
const plan = {income:30000,goal:8000};

assert.equal(intent('How much on food?').focus,'Food');
assert.equal(intent('Why did that go up?',food).command,'Compare');
assert.equal(intent('Show those purchases',food).focus,'Food');
assert.equal(intent('What about last month?',food).focus,'Food');
assert.equal(intent('Show all categories',food).focus,undefined);
assert.equal(intent('What about PET supplies?',food).focus,'Pet supplies');
assert.equal(intent('I earn 30,000 and want to save 8,000').income,30000);
assert.equal(intent('What if I save another 2,000?',plan).goal,10000);
assert.equal(intent('Can I save 2,000 less?',plan).goal,6000);
assert.equal(intent('Can I afford a new phone?',plan).awaiting,'purchase');
assert.equal(intent('1500',{...plan,awaiting:'purchase'}).purchase,1500);
assert.equal(intent('8000',{awaiting:'goal',waitingPurchase:1500}).purchase,1500);
assert.equal(intent('30000',{goal:8000,awaiting:'income'}).income,30000);
assert.equal(intent('Can I afford 1500?',plan).goal,8000);
assert.equal(intent('Show me my savings tips').coach,true);
assert.equal(intent('Save 20%',plan).goal,undefined);
assert.equal(intent('Save 20k',plan).goal,undefined);
assert.equal(intent('My OTP is not arriving').issue,'otp');
assert.equal(intent('Still not working',{issue:'otp'}).more,true);
assert.equal(intent('I was double charged').command,'Check for duplicates');
assert.equal(intent('How to export expenses?').issue,'export');
assert.equal(intent('otp 123456').private,true);
assert.equal(intent('123456',{issue:'otp'}).private,true);
assert.equal(intent('my email is test@example.org').private,true);

assert.equal(intent('What if I cut food by 20%?').percent,20);
assert.equal(intent('Cut my pet supplies spending by 10 percent').focus,'Pet supplies');
assert.equal(intent('What about 5%?',{scenario:'food'}).focus,'Food');
assert.equal(intent('Spend 12% less on transport').percent,12);
for (const bad of ['Cut food by 0%','Reduce transport by 125%','What about 30%?','Cut rent by 10%','Cut transport by 5.5%'])
  assert.equal(intent(bad).percent,undefined);
assert.equal(intent('Why?',{weekly:true}).weeklyDrivers,true);
console.log('Conversation checks passed.');

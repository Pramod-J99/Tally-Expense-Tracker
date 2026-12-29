// Run with Node. All speech, timing and microphone events are simulated.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const code = fs.readFileSync(path.join(__dirname,'../../main/resources/static/assets/voice.js'),'utf8');
const controls = new Map();
function $(id) {
  if (!controls.has(id)) controls.set(id,{
    hidden:false,checked:false,dataset:{},parentElement:{},reportValidity:()=>true,
    showModal(){this.open=true;}, close(){this.open=false;}
  });
  return controls.get(id);
}
let mic, speaker, clock, requests=[];
const document = {addEventListener(name,handler){this[name]=handler;}};
const window = {
  isSecureContext:true, addEventListener(){},
  SpeechRecognition:class {
    start(){mic=this;this.onstart();}
    stop(){mic=null;this.onend();}
    abort(){this.stop();}
  },
  SpeechSynthesisUtterance:class {constructor(text){this.text=text;}},
  speechSynthesis:{speak(s){assert.equal(mic,null);speaker=s;},cancel(){speaker=null;}}
};
const api = vm.runInNewContext(code+'\n({voiceQuestion,spokenAnswer,initTallyVoice})',
  {window,document,$,SpeechSynthesisUtterance:window.SpeechSynthesisUtterance,
    setTimeout(fn){clock=fn;return 1;},clearTimeout(){clock=null;}});
assert.equal(api.voiceQuestion('I earn thirty thousand and want to save eight thousand'),'I earn 30000 and want to save 8000');
assert.equal(api.voiceQuestion('Can I afford fifteen hundred rupees?'),'Can I afford 1500?');
assert.equal(api.voiceQuestion('Save 2.5 thousand'),'Save 2500');
assert.equal(api.voiceQuestion('No O T P'),'No OTP');
const answer = {period:'June',data:{currency:'INR',tools:['PLAN'],plan:{income:30000,target:8000,
  proposed:22000,purchase:1500,available:12.50,days:1,daily:12.50}}};
assert.match(api.spokenAnswer(answer),/12 rupees and 50 paise/);
api.initTallyVoice(async (text,cloud)=>{requests.push({text,cloud});return answer;});
const say = text=>mic.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:text}}]});
const mode = ()=>$('voiceDialog').dataset.mode;
(async()=>{
  $('voiceAuto').checked=true;
  $('voiceOpen').onclick();
  assert.equal(mode(),'idle');
  assert.equal(mic,undefined);
  $('voiceCloud').checked=true;
  $('voiceStart').onclick();
  assert.equal(mode(),'listening');
  say('Can I afford 1500?');
  await new Promise(setImmediate);
  assert.equal(mode(),'speaking');
  assert.equal(requests[0].cloud,true);
  assert.equal($('voiceCloud').checked,false);
  for(let n=0;n<5 && mode()==='speaking';n++) speaker.onend();
  assert.equal(mode(),'gap');
  clock();
  assert.equal(mode(),'listening');
  say('Can I afford 1600?');
  $('voiceEnd').onclick();
  await new Promise(setImmediate);
  assert.equal(requests[1].cloud,false);
  assert.equal($('voiceDialog').open,false);
  assert.equal(mic,null);
  $('voiceOpen').onclick();
  $('voiceStart').onclick();
  mic.onerror({error:'not-allowed'});
  assert.equal(mode(),'idle');
  assert.match($('voiceReply').textContent,/Allow microphone/);
  $('voiceStart').onclick();
  $('currency').textContent='INR';
  say('Spent 45 dollars on lunch');
  await new Promise(setImmediate);
  assert.equal(mode(),'idle');
  assert.match($('voiceReply').textContent,/profile currency/);
  $('voiceStart').onclick();
  const stale=mic;
  document.hidden=true;
  document.visibilitychange();
  stale.onend();
  assert.equal(mic,null);
  assert.equal($('voiceDialog').open,false);
  assert.equal(requests.length,2);
  console.log('Voice checks passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});

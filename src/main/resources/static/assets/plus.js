'use strict';

function tallyLanguage(text,lang) {
  if (/[\u0c00-\u0c7f]/.test(text)) return 'te-IN';
  if (/[\u0900-\u097f]/.test(text)) return 'hi-IN';
  return lang || 'en-IN';
}
function tallyPhrase(lang,en,te,hi) {
  return lang==='te-IN'?te:lang==='hi-IN'?hi:en;
}
function commandText(text) {
  return text.trim().toLowerCase().replace(/[.?!।]+$/u,'')
    .replace(/[०-९]/g,c=>String(c.charCodeAt(0)-2406)).replace(/[౦-౯]/g,c=>String(c.charCodeAt(0)-3174))
    .replace(/బిర్యానీ|బిర్యాని|बिरयानी/g,'biryani').replace(/పెట్రోల్|पेट्रोल/g,'petrol')
    .replace(/భోజనం|ఆహారం|खाना|खाने/g,'food').replace(/కాఫీ|कॉफी/g,'coffee')
    .replace(/రవాణా|यात्रा/g,'transport').replace(/మరియు|और/g,' and ')
    .replace(/రూపాయలు|రూపాయల|రూపాయిలు|रुपये|रुपए|रुपयों|rupees?|dollars?|rupaye|rupayalu|₹|\$/g,' ')
    .replace(/నిన్న|कल|ninna/g,'yesterday').replace(/ఈ ?రోజు|आज|ivala|iroju/g,'today')
    .replace(/ఖర్చు చేశాను|ఖర్చు చేసాను|खर्च किए|खर्च किया|kharchu chesanu|kharch kiya/g,'spent')
    .replace(/కోసం|पर|के लिए/g,' on ').replace(/\s+/g,' ').trim();
}
const expensePatterns = [
    ['FOOD',/^(?:food|biryani|breakfast|zomato|lunch|dinner|coffee|swiggy|pizza|grocery|groceries|tea|steak|snack|milk|restaurant)$/],
    ['TRANSPORT',/^(?:bus|transport|petrol|fuel|uber|train|auto|taxi|metro|diesel|ola)$/],
    ['HEALTHCARE',/^(?:medicine|hospital|doctor|healthcare)$/],
    ['ENTERTAINMENT',/^(?:movie|netflix|cinema|entertainment)$/],
    ['SHOPPING',/^(?:amazon|shopping|shoes|books|clothes|flipkart)$/],
    ['UTILITIES',/^(?:electricity|utilities|recharge|internet|broadband)$/]
];
function expenseType(title) {
  const words=title.toLowerCase().split(/[^a-z]+/);
  return expensePatterns.find(([,pattern])=>words.some(word=>pattern.test(word)))?.[0] || 'OTHER';
}
function wrongCurrency(raw,unit) {
  return unit==='INR' ? /\$|\busd\b|\bdollars?\b/i.test(raw) :
    unit==='USD' && /₹|\binr\b|\brupees?\b|रुप|రూపా/i.test(raw);
}
function expenseDraft(raw,unit,today) {
  let q = commandText(raw);
  if (/ఎంత|कितन|kitna|entha|क्या|ఎందుకు|ఎలా|क्यों|[?]/i.test(raw)) return null;
  q = q.replace(/^(నేను|मैंने|maine|nenu)\s+/,'').replace(/(?:खर्च किये|खर्च किया है|ఖర్చు పెట్టాను)/g,'spent');
  if (!/\b(spent|paid|bought|add|record|log)\b/.test(q) ||
      /\b(how|what|if|compare|much|show|should|why|would|could|did|have|not|don.t|total|save|budget|my|can|never|undo|without|delete)\b|[?]/.test(q)) return null;
  if (wrongCurrency(raw,unit)) return [];
  if (/\b(week|month|year|tomorrow|ago|last|every|monthly|percent)\b|[%/]|-\s*\d/.test(q)) return [];
  if (/\byesterday\b/.test(q) && /\btoday\b/.test(q)) return [];
  const date = new Date(today+'T12:00:00');
  if (/\byesterday\b/.test(q)) date.setDate(date.getDate()-1);
  q = q.replace(/\b(?:today|yesterday|i|just|spent|paid|bought|add|record|log|an?|expenses?|of|for|on|inr|usd|rs)\b\.?/g,' ')
    .replace(/(\d),(?=\d{3}\b)/g,'$1').trim();
  const parts = q.split(/\band\b|,\s+/);
  if (!parts.length || parts.length>5) return [];
  const items = [];
  for (const part of parts) {
    const value = part.replace(/\s+/g,' ').trim();
    const m = value.match(/^(\d{1,10}(?:\.\d{1,2})?) (.+)$/) || value.match(/^(.+) (\d{1,10}(?:\.\d{1,2})?)$/);
    if (!m) return [];
    const [amount,title] = /^\d/.test(m[1])?[Number(m[1]),m[2]]:[Number(m[2]),m[1]];
    if (!amount || !/^[\p{L}\p{M}][\p{L}\p{M} '.-]{0,59}$/u.test(title)) return [];
    items.push({title:title[0].toUpperCase()+title.slice(1),category:expenseType(title),amount,expenseDate:dateValue(date)});
  }
  return items;
}

function receiptFields(text) {
  const lines = text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  const totals = lines.filter(s=>/^(?:grand total|net total|amount paid|total(?: amount| due)?|amount due)\b/i.test(s));
  const amount = totals.at(-1)?.replaceAll(',','').match(/(\d{1,10}(?:\.\d{1,2})?)\s*(?:INR|USD)?$/i)?.[1];
  const title = lines.slice(0,4).find(s=>/^[a-z][a-z &.'-]{2,55}$/i.test(s) && !/invoice|receipt|tax bill|thank you/i.test(s));
  const date = text.match(/\b(20\d\d)[/-](\d\d)[/-](\d\d)\b/);
  return {title:title||'',amount:amount||'',date:date?date.slice(1).join('-'):''};
}

async function readReceipt(file,signal) {
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type) || file.size>8*1024*1024)
    throw Error('Choose a JPEG, PNG or WebP under 8 MB.');
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const scale = Math.min(1,1500/Math.max(image.width,image.height));
  const w = canvas.width = Math.round(image.width*scale), h = canvas.height = Math.round(image.height*scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,w,h);
  ctx.drawImage(image,0,0,w,h);
  image.close();
  const pixels = ctx.getImageData(0,0,w,h).data;
  const body = new Uint8Array(w*h);
  for (let i=0;i<body.length;i++) body[i]=(pixels[i*4]+2*pixels[i*4+1]+pixels[i*4+2])/4;
  const result = await fetch('/api/finance/assistant/scan?width='+w+'&height='+h,
    {method:'POST',headers:{'Content-Type':'application/octet-stream',Authorization:'Bearer '+session.token},body,signal,cache:'no-store'});
  const data = await result.json();
  if (!result.ok || !data.text) throw Error(data.message||'No text found. Try cropping closer.');
  return receiptFields(data.text);
}

function targetProgress(goal) {
  const remaining = Math.round(goal.target*100)-Math.round(goal.saved*100);
  if (remaining<0 || !(goal.target>0 && goal.contribution>0 && goal.saved>=0)) return '';
  const n = Math.ceil(remaining/Math.round(goal.contribution*100));
  return n===0?'Goal reached':n+' month'+(n===1?'':'s')+' to go';
}

function weeklyExplanation(r,format) {
  const cents=n=>Math.round(n*100);
  const delta=cents(r.week)-cents(r.priorWeek);
  const intro=delta===0?'Spending was unchanged.':'You spent '+format(Math.abs(delta)/100)+(delta>0?' more':' less')+' than in the previous seven days.';
  if (!r.drivers.length) return intro+' No category totals changed.';
  const rows=r.drivers.map(d=>{
    const change=cents(d.week)-cents(d.previous);
    const reason=d.count!==d.priorCount?'purchases went from '+d.priorCount+' to '+d.count:
      'the average purchase went from '+format(d.previous/d.priorCount)+' to '+format(d.week/d.count);
    return d.category+(change>0?' rose by ':' fell by ')+format(Math.abs(change)/100)+', and '+reason+'.';
  });
  return [intro,...rows].join(' ');
}

function initPlus(refresh,notify,onSaved) {
  const endpoint = 'finance/assistant/';
  const unit = ()=>$('currency').textContent;
  let report, serial=0, draft, scan, saving=false;
  const stat = (label,value)=>{
    const box = element('div','pulse-stat');
    box.append(element('small','',label),element('b','',value));
    $('pulseGrid').append(box);
  };
  // A new tab visit or a successful write always forces a fresh snapshot.
  let inFlight, freshUntil=0;
  function check(reuse=false) {
    if (reuse && inFlight) return inFlight;
    if (reuse && report && performance.now()<freshUntil) return Promise.resolve();
    const task=loadCheckup().finally(()=>{if(inFlight===task) inFlight=null;});
    inFlight=task;
    return task;
  }
  async function loadCheckup() {
    const id=++serial;
    try {
      const r=await api(endpoint+'checkup');
      if (id!==serial) return;
      report=r;
      freshUntil=performance.now()+15000;
      const diff = (Math.round(r.week*100)-Math.round(r.priorWeek*100))/100;
      $('pulseGrid').replaceChildren();
      $('pulseDates').textContent = 'Last 7 days through '+displayDate(r.asOf);
      stat('Spent in 7 days',money(r.week));
      stat('Vs. prior 7 days',diff===0?'Unchanged':money(Math.abs(diff))+(diff>0?' more':' less'));
      stat('Month-end estimate',r.estimate==null?'From day 7':money(r.estimate));
      stat(r.goal?r.goal.title:'Savings goal',r.goal?targetProgress(r.goal):'No goal yet');
      const alerts=[];
      if (r.budget && Math.max(r.spent+r.reserved,r.estimate||0)>=r.budget*.85)
        alerts.push('Your spending or forecast is near or above your monthly limit of '+money(r.budget)+'.');
      if (r.outliers.length) alerts.push('Review '+r.outliers.length+' unusually large purchase'+(r.outliers.length===1?'':'s')+'.');
      if (r.repeats.length) alerts.push('Possible subscriptions found.');
      $('pulseAlert').hidden=!alerts.length;
      $('pulseAlert').textContent=alerts.join(' ');
      const box=$('pulseDetail');
      box.replaceChildren();
      const note=s=>box.append(element('p','',s));
      note('Current month through today in India: '+money(r.spent)+' spent. Pending recurring bills: '+money(r.reserved)+'.');
      note('From day 7, the estimate uses your daily average times the days in the month, or spending plus pending bills if higher.');
      if (r.drivers.length) note(weeklyExplanation(r,money));
      if (r.goal) note(r.goal.title+' · '+r.goal.currency+' '+r.goal.saved+' saved toward '+r.goal.target+' at '+r.goal.contribution+' per month.');
      if (r.outliers.length) note('Over three times your average purchase in the preceding 60 days: '+r.outliers.map(x=>x.title+' ('+money(x.amount)+')').join(', ')+'.');
      if (r.repeats.length) note('Same title and amount in at least three of four months: '+r.repeats.map(x=>x.title+' ('+money(x.amount)+')').join(', ')+'. Check whether these are subscriptions.');
    } catch {
      if (id===serial) {
        report=null;
        $('pulseGrid').textContent='Weekly report unavailable. Reopen Ask Tally to retry.';
        $('pulseDetail').replaceChildren();
        $('pulseAlert').hidden=true;
      }
    }
  }
  $('pulseMore').onclick=()=>{
    $('pulseDetail').hidden=!$('pulseDetail').hidden;
    $('pulseMore').setAttribute('aria-expanded',String(!$('pulseDetail').hidden));
    $('pulseMore').textContent=$('pulseDetail').hidden?'Details':'Hide details';
  };
  const goalValues=()=>({title:$('targetName').value.trim(),target:Number($('targetCost').value),
    saved:Number($('targetSaved').value),contribution:Number($('targetMonthly').value),currency:unit()});
  $('targetForm').oninput=()=>{
    const goal=goalValues();
    $('targetEstimate').textContent=unit()+' · '+(targetProgress(goal)||'Check the amounts above.');
  };
  $('goalOpen').onclick=()=>{
    if (!report) return notify('Wait for the weekly report, then retry.');
    const g = report.goal;
    $('targetName').value=g?.title||'';
    $('targetSaved').value=g?.saved||0;
    $('targetMonthly').value=g?.contribution||'';
    $('targetCost').value=g?.target||'';
    $('targetRemove').hidden=!g;
    $('targetForm').oninput();
    if(g && g.currency!==unit()) $('targetEstimate').textContent='Saved in '+g.currency+'. Review all amounts before replacing in '+unit()+'.';
    showError('targetError','');
    $('targetDialog').showModal();
  };
  $('targetCancel').onclick=()=>$('targetDialog').close();
  async function goalUpdate(remove) {
    const buttons=$('targetForm').querySelectorAll('button');
    buttons.forEach(b=>b.disabled=true);
    try {
      await api(endpoint+'goal',remove?'DELETE':'PUT',remove?undefined:goalValues());
      $('targetDialog').close();
      await check();
      notify(remove?'Goal removed.':'Goal saved.');
    } catch(e) {showError('targetError',e.message);}
    finally {buttons.forEach(b=>b.disabled=false);}
  }
  $('targetRemove').onclick=()=>{if(confirm('Remove this savings goal?')) goalUpdate(true);};
  $('targetForm').onsubmit=e=>{e.preventDefault();goalUpdate(false);};
  $('scanOpen').onclick=()=>{
    $('scanStatus').textContent='';
    $('scanDialog').showModal();
  };
  $('scanCancel').onclick=()=>$('scanDialog').close();
  $('scanDialog').onclose=()=>{scan?.abort();$('receiptFile').value='';};
  $('scanNow').onclick=async()=>{
    const job = scan = new AbortController();
    $('scanNow').disabled=true;
    $('scanStatus').textContent='Reading receipt…';
    try {
      const fields = await readReceipt($('receiptFile').files[0],job.signal);
      if(job.signal.aborted || !$('scanDialog').open) return;
      $('scanDialog').close();
      document.querySelector('[data-screen=overview]').click();
      $('add').click();
      $('category').value='';
      $('title').value=fields.title;
      $('title').dispatchEvent(new Event('input'));
      $('amount').value=fields.amount;
      if(fields.date) $('expenseDate').value=fields.date;
      $('receiptReview').hidden=false;
    } catch(e) {if(!job.signal.aborted) $('scanStatus').textContent=e.message;}
    finally {$('scanNow').disabled=false;}
  };

  function discard() {
    draft=null;
    document.querySelectorAll('.draft-actions').forEach(row=>row.remove());
  }
  function draftResult(lang) {
    const d=draft;
    const list=d.items.map((x,i)=>(i+1)+'. '+x.title+', '+money(x.amount)+', '+categories[x.category][0]).join('. ');
    const date=displayDate(d.items[0].expenseDate);
    const prompt=tallyPhrase(lang,'Say “confirm save”, “change item 1 to 300” or “cancel”.',
      'సేవ్ చేయడానికి “సేవ్ చేయి” లేదా రద్దు చేయడానికి “రద్దు” అనండి.',
      '“सेव करो” या “रद्द करो” बोलें।');
    return {message:date+' · '+list+'. '+prompt,draft:d};
  }
  async function handle(command,lang,voice) {
    const q=commandText(command);
    const phrase=(...options)=>tallyPhrase(lang,...options);
    const summary=()=>({message:phrase('That draft is no longer active. Please repeat the expenses.',
      'ఆ ముసాయిదా ముగిసింది. ఖర్చులను మళ్ళీ చెప్పండి.','वह ड्राफ्ट समाप्त हो गया। खर्च फिर से बताएं।')});
    if (/^(?:confirm save|save expenses?|save them|సేవ్ చేయి|సేవ్ చెయ్యి|save cheyi|सेव करो|save karo)$/.test(q)) {
      if (!draft || Date.now()>draft.expires || draft.voice!==voice || saving) {discard();return summary();}
      const d=draft;
      saving=true;
      discard();
      try {
        const result=await api(endpoint+'reviewed-expenses','POST',{
          reviewId:d.id,confirmed:true,currency:d.currency,items:d.items
        });
        await Promise.allSettled([refresh(0),check(),onSaved()]);
        const n=result.count;
        const status=report?.budget && report.spent>=report.budget*0.85 ?
          phrase(' You’ve used '+Math.floor(100*report.spent/report.budget)+'% of this month’s limit.',' ఈ నెల పరిమితికి దగ్గరగా ఉన్నారు.',' आप महीने की सीमा के करीब हैं।'):'';
        return {message:phrase('Saved '+n+' expense'+(n===1?'':'s')+'.',n+' ఖర్చులు సేవ్ అయ్యాయి.',n+' खर्च सेव हो गए।')+status};
      } catch {
        return {message:'I could not verify the save. Check Overview before trying again.'};
      } finally {saving=false;}
    }
    if (/^(cancel|no|discard|రద్దు|వద్దు|రద్దు చేయి|रद्द करो|नहीं)$/.test(q)) {
      discard();
      return {message:phrase('Draft cancelled. Nothing saved.','రద్దు చేశాను. ఏమీ సేవ్ చేయలేదు.','रद्द कर दिया। कुछ सेव नहीं हुआ।')};
    }
    const edit=q.match(/^(?:change|correct|make) (?:item )?(\d) (?:to )?(\d{1,10}(?:\.\d{1,2})?)$/);
    if (edit && draft && draft.voice===voice && draft.items[Number(edit[1])-1] &&
        Number(edit[2])>0 && Date.now()<draft.expires) {
      const d=draft;
      discard();
      d.items[Number(edit[1])-1].amount=Number(edit[2]);
      draft={...d,id:crypto.randomUUID()};
      return draftResult(lang);
    }
    discard();
    const screen = /^(?:open|go to|show me|take me to) (?:the |my )?(?:overview|dashboard|expenses)$|^ओवरव्यू खोलो$|^డాష్‌బోర్డ్ తెరువు$/.test(q)?'overview':
      /^(?:open|go to|show me) (?:my )?(?:monthly plan|plan|budget planner)$|^प्लान खोलो$|^ప్లాన్ తెరువు$/.test(q)?'plan':
      /^(?:open|go to|show me) (?:my )?(?:trends|reports?|charts?)$|^ट्रेंड्स खोलो$|^ట్రెండ్స్ తెరువు$/.test(q)?'trends':null;
    if (screen) return {screen,message:'Opening '+screen+'.'};
    const items=expenseDraft(command,unit(),dateValue(new Date()));
    if (items) {
      if (!items.length || !crypto.randomUUID) return {message:'I couldn’t verify those amounts. Use your account currency and try “Spent 250 on lunch and 100 on petrol”.'};
      draft={items,currency:unit(),expires:Date.now()+90000,id:crypto.randomUUID(),voice};
      return draftResult(lang);
    }
    if (/\b(?:forecast|prediction|projected|predict|week|weekly|unusual|anomalies|subscriptions?|goal progress|my savings goal)\b|ఈ వారం|इस हफ्ते|అంచనా|अनुमान/.test(q) && !/last week|next week|yesterday|weeks ago/.test(q)) {
      await check(true);
      const r=report;
      if (!r) return {message:'I couldn’t load your report. Please try again.'};
      if (/goal/.test(q)) return {message:r.goal?r.goal.title+' · '+targetProgress(r.goal)+' at '+r.goal.currency+' '+r.goal.contribution+' a month.':'Use Savings goal to set a target.'};
      if (/subscription|unusual|anomal/.test(q)) {
        const repeat=/subscription/.test(q), list=repeat?r.repeats:r.outliers;
        return {message:list.length?(repeat?'Possible recurring charges: ':'Unusually large purchases: ')+list.map(x=>x.title+', '+money(x.amount)).join('. ')+'. Please check your records.':'No matches in the current report.'};
      }
      if (/\bweek\w*\b/.test(q) && /\b(?:changed?|why|explain|drove|drivers?|categories)\b/.test(q))
        return {weekly:true,message:weeklyExplanation(r,money)};
      if (/week|వారం|हफ्ते/.test(q)) return {weekly:true,message:phrase('You spent '+money(r.week)+' in the last seven days and '+money(r.priorWeek)+' in the previous seven.',
        'గత ఏడు రోజుల ఖర్చు '+money(r.week)+'. అంతకుముందు ఏడు రోజులు '+money(r.priorWeek)+'.',
        'पिछले सात दिनों में '+money(r.week)+' और उससे पहले के सात दिनों में '+money(r.priorWeek)+' खर्च हुए।')};
      const n=money(r.estimate);
      return {message:r.estimate==null?'I need at least seven days this month for a forecast.':phrase(
        'At this pace, estimated month-end spending is '+n+'. This accounts for pending bills.',
        'ఈ నెల అంచనా ఖర్చు '+n+'.','इस महीने का अनुमानित खर्च '+n+' है।')};
    }
    return null;
  }
  function buttons(section,d,send) {
    const box=element('div','draft-actions');
    for (const [label,text] of [['Confirm save','Confirm save'],['Cancel','Cancel']]) {
      const b=element('button',text==='Cancel'?'link-button':'btn action',label);
      b.type='button';
      b.onclick=()=>{if(draft===d) send(text);};
      box.append(b);
    }
    section.append(box);
  }
  return {handle,buttons,check,discard,hasDraft:()=>!!draft};
}

// Common spoken shortcuts in Indian English, Telugu, Hindi and mixed scripts.
function localQuestion(raw) {
  const q=commandText(raw);
  const last=/గత నెల|పోయిన నెల|पिछले महीने|पिछला महीना|pichle mahine|poyina nela/.test(q);
  const suffix=last?' last month':'';
  if (/రోజు[కక]ి|రోజుకు|daily entha|rojuki|roz kitna|रोज़?|प्रतिदिन/.test(q)) return 'Daily spending limit';
  if (/మిగిలి|మిగిలింది|migili|बाकी|बचा|bacha|budget entha|బడ్జెట్|बजट/.test(q)) return 'How much is left in my budget?'+suffix;
  if (/ఎందుకు|enduku|क्यों|kyun/.test(q)) return 'Why did that change?';
  if (/ఓటీపీ|ओटीपी|otp nahi|otp raal/.test(q)) return 'OTP not arriving';
  if (/ఎంత|ఖర్చు|खर्च|कितना|kitna|entha|kharch/.test(q)) {
    const category=q.match(/\b(food|transport|shopping|utilities|healthcare|entertainment)\b/);
    return (category?'How much on '+category[0]:'Monthly summary')+suffix;
  }
  if (last) return 'What about last month?';
  return raw;
}

function localizedReply(result,lang) {
  const a=result?.data;
  if (!a || lang==='en-IN' || a.guidance) return null;
  const say=(te,hi)=>lang==='te-IN'?te:hi;
  const n=money(a.focus?.spent??a.spent);
  if (a.tools.includes('COMPARE')) {
    const before=money(a.focus?.previous??a.previous);
    return say('ఎంచుకున్న నెలలో ఖర్చు '+n+'. గత నెలలో '+before+'.','चुने हुए महीने में खर्च '+n+' था। पिछले महीने में '+before+' था।');
  }
  if (a.tools[0]==='PLAN') {
    const p=a.plan;
    if (p.available==null) return say('ముందుగా నెల బడ్జెట్ ఎంచుకోండి.','पहले महीने का बजट तय करें।');
    if (p.available<0) return say('బడ్జెట్ కంటే '+money(-p.available)+' ఎక్కువ.','बजट से '+money(-p.available)+' अधिक है।');
    const left=money(p.available);
    return say('బిల్లుల తర్వాత '+left+' మిగులుతుంది.'+(p.days?' రోజుకు '+money(p.daily)+' ఖర్చు చేయవచ్చు.':''),
      'बिल के बाद '+left+' बचेगा।'+(p.days?' रोज़ '+money(p.daily)+' खर्च कर सकते हैं।':''));
  }
  if (a.focus || a.tools[0]==='SUMMARY') {
    const label=a.focus?.name||'';
    return say('ఎంచుకున్న నెలలో '+label+' ఖర్చు '+n+'.','चुने हुए महीने का '+label+' खर्च '+n+' है।');
  }
  return null;
}

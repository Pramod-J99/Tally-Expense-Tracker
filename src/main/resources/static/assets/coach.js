'use strict';

// Fit a small nearest-neighbour intent model on first use. Only the labeled examples below
// are training data. The input, history and account values never become training examples.
const situationModel = (() => {
  const samples = {
    transfer: ['send money','i want to send #','could i transfer #','sending my mom #','wire cash to a friend','remit # to family','i need to send my brother money','transfer funds','i wanna snd #','can you send #','can i give my sister #','lend my friend #','pay someone #'],
    purchase: ['i want to spend #','planning to spend #','thinking of buying a phone','can i afford #','buy a new laptop for #','i need to buy something','can i get a bike for #','i wanna spend #','i want to purchase','i am considering a purchase','would spending # be okay','i might splurge on shoes','is # too much for a phone','looking to buy a car','should i pay # for this','spend # on clothes','i would like to spend #','thinking of spending #','i need to pay rent','can i cover # for rent','buying a gift for #','is it wise to spend #','i want to spnd #','i plan to get a laptop'],
    pressure: ['my pay is late','i can’t pay my bills','i cannot afford rent','short of money this month','my paycheck is delayed','i have no savings left','i am broke','my salary is late','short on cash','i lost my job','i have no money left','rent is due and i am short','cannot make ends meet','how do i get through until payday','i am struggling with bills','i am running out of money','my salary was delayed','i cannot pay my rent','i have a cash crunch','i am stressed about money','too many bills','i am behind on payments','money is tight','help me survive till payday'],
    reserve: ['emergency fund','how much should i keep for emergencies','build a safety net','rainy day fund','save an emergency buffer','prepare for job loss','how many months of savings should i have','saving for emergencies','need a safety cushion','build an emergency stash'],
    debt: ['drowning in debt','how do i pay off my debts','which debt should i pay first','i have multiple loans','credit card debt','how to pay off my credit card','debt snowball','get out of debt','pay down debt','i owe money','paying off loans','debt avalanche','pay off credit cards'],
    other: ['help me plan','how much did i spend','i spent # on food','show spending','monthly summary','did i send money','save money','show all purchases','my savings','my monthly budget','where is my money','what can you do','my biggest purchase','i borrowed money','can i borrow money','how much can i spend','my spending limit','how much did i pay','i paid # for rent','show me my bills','why am i over budget','what are my expenses','how much is left','what did i buy','i want to save #','i want to earn #','how to spend less']
  };
  let data;
  function vector(input) {
    const text=' '+input.toLowerCase().replace(/\d[\d,.]*/g,'#').replace(/[^a-z#]+/g,' ').trim()+' ';
    const features=new Set(text.trim().split(' ').filter(w=>w.length>2));
    for(let n=3;n<=4;n++) for(let i=0;i+n<=text.length;i++) features.add(':'+text.slice(i,i+n));
    return features;
  }
  function fit() {
    const rows=Object.entries(samples).flatMap(([label,examples])=>examples.map(e=>({label,x:vector(e)})));
    const counts=new Map();
    for (const {x} of rows) for (const t of x) counts.set(t,(counts.get(t)||0)+1);
    const weight=t=>Math.log(1+rows.length/(1+(counts.get(t)||0)))**2;
    const length=x=>Math.sqrt([...x].reduce((s,t)=>s+weight(t),0));
    for(const row of rows) row.norm=length(row.x);
    return {rows,length,weight};
  }
  return text=>{
    const {rows,length,weight}=data||=fit();
    const x=vector(text), norm=length(x), best={};
    for(const row of rows) {
      let dot=0;
      for(const t of row.x) if(x.has(t)) dot+=weight(t);
      const similarity=dot/(norm*row.norm);
      best[row.label]=Math.max(best[row.label]||0,similarity);
    }
    const [[kind,score],[,second]]=Object.entries(best).sort((a,b)=>b[1]-a[1]);
    return score>=.35 && score-second>=.055 && kind!=='other' ? kind : null;
  };
})();

function minorUnits(value) {
  const n=value.replace(/\s/g,'');
  const magnitude=n.endsWith('lakh')?100000:/k$|thousand$/.test(n)?1000:1;
  const numeric=n.replace(/(?:k|thousand|lakh)$/,'');
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/.test(numeric)) return null;
  const [whole,part='']=numeric.replaceAll(',','').split('.');
  const cents=(Number(whole)*100+Number(part.padEnd(2,'0')))*magnitude;
  return cents>0 && cents<=999999999999 ? cents : null;
}

function planSituation(text,prior={}) {
  const q=text.trim().toLowerCase().replace(/[?!]+$/,'').replace(/\s+/g,' ');
  const old=prior.situation;
  if (/\b(?:spent|paid|bought|sent|transferred|did|yesterday|last week|logged|delete|cancel|remove|confirm|already|history|compare|how much can i spend|daily|reduce|cut|emi|interest|per day)\b|%/.test(q)) return;
  const values=[...q.matchAll(/\d[\d,]*(?:\.\d+)?(?:\s*(?:k|thousand|lakh))?\b/g)];
  // Separate explicit income and savings figures from the item price. Never
  // silently pick one amount out of alternatives or treat a term as a price.
  if (values.length>=2 && values.length<=3 && /\b(?:buy|afford|spend|purchase|costs?|pay for)\b/.test(q)) {
    const fields={};
    for (const m of values) {
      const prefix=q.slice(0,m.index).replace(/(?:inr|rs\.?|₹|\$|usd)?\s*$/,'').trim();
      const key=/\b(?:earn|earning|make|income|salary|take home)(?: is| of)?$/.test(prefix)?'income':
        /\b(?:save|set aside|goal|savings target)(?: is| of)?$/.test(prefix)?'goal':'amount';
      if (fields[key] || /[-.]$/.test(prefix)) return {error:true};
      fields[key]=minorUnits(m[0]);
      if (fields[key]==null) return {error:true};
    }
    if(fields.amount && !/\b(?:months?|days?|years?|each|per|million|crore|hundred)\b/.test(q)) return {kind:'purchase',...fields};
    return {error:true};
  }
  const match=values[0];
  const cents=match?minorUnits(match[0]):null;
  const badValue=values.length>1 || (match && (cents==null || /[-.]\s*(?:inr|usd|rs\.?|₹|\$)?\s*$/.test(q.slice(0,match.index))
    || /\d\s*(million|crore|hundred|each)\b/.test(q)));
  const invalid=badValue || /\d\s*(per|monthly|a month)\b/.test(q);
  const rest=match?q.replace(match[0],'').replace(/\b(?:inr|usd|rs|rupees|dollars)\b|[₹$.,]/g,'').trim():q;
  const single=match && !rest;
  if (old && ['reserve','pressure','debt'].includes(old.kind)) {
    if (match && prior.awaiting==='essentials' && (single || /essential|cost|per month/.test(q)))
      return badValue ? {error:true} : {kind:old.kind,essentials:cents};
    if(!match && /^(why|what should i do|explain)$/.test(q)) return old;
  }
  // Follow-up timing depends on the amount the person can actually put away.
  if (old?.amount && (/\b(?:how long|how many months|when can i (?:buy|afford)|save up|time to save)\b/.test(q)
      || prior.awaiting==='monthly' && match && (single || /\b(?:save|monthly|month|put aside)\b/.test(q)))) {
    const perMonth=match && (single || /\b(?:save|monthly|month|put aside)\b/.test(q));
    if(perMonth && badValue) return {error:true};
    return {...old,timing:true,monthly:perMonth?cents:null};
  }
  const hint=old && (/\b(?:salary|earn|income|make per month)\b/.test(q)?'income':
    /\b(?:save|goal|set aside|keep aside)\b/.test(q)?'goal':
    /^(?:what if|what about|how about|instead|make it|change it to|actually|only|try)(?:\s+instead)?$/.test(rest)?'amount':
    single?prior.awaiting:null);
  const clarify=old && /^(?:i meant |i mean |a |it.s a )?(?:purchase|spending|spend|transfer|sending|send)$/.test(q);
  const follow=old && /^(?:why|explain|what should i do|what are my options|show the math|can i afford it|can i do it|how much is left|what can i spend instead)$/.test(q);
  if (old && ['purchase','transfer'].includes(old.kind) && (follow || clarify || (hint && match))) {
    if(hint==='income' || hint==='goal' ? badValue : invalid) return {error:true};
    const next={...old,detail:!!follow,timing:false};
    if (clarify) next.kind=/send|transfer/.test(q)?'transfer':'purchase';
    if (hint && match) next[hint]=cents;
    return next;
  }
  if (/\b(?:do not|don't|didn't|never|not planning|not going|avoid|how much have|have i|when was)\b/.test(q)) return;
  let kind=situationModel(q);
  if (match && /\bi (?:need|want|would like) (?:a |an |new ).*\bfor\b/.test(q)) kind='purchase';
  if (/\b(?:send|transfer|wire|remit|snd)\b/.test(q) && (match || /\b(?:money|cash|funds)\b/.test(q))) kind='transfer';
  else if (/\b(?:i (?:would like|want|need|plan|intend|am going|have) (?:to|ro)|i wanna|thinking of|planning to|should i|i might) (?:spend(?:ing)?|buy(?:ing)?|purchase|pay for|spnd)\b/.test(q)) kind='purchase';
  if (kind!=='transfer' && match && /\b(?:can i|could i|should i|how can i|i have to|i need to) (?:spend|buy|afford|pay|purchase|get)\b/.test(q)) kind='purchase';
  if(!kind) return;
  if (['pressure','debt','reserve'].includes(kind)) return {kind};
  if (kind==='purchase' && prior.awaiting==='purchase') return;
  if (kind==='purchase' && !/\b(?:buy|buying|get|spend|spending|spnd|splurge|afford|pay|purchase|cover|need|want|like|too much|costs?)\b/.test(q)) return;
  if (invalid || (/\d/.test(q) && !match)) return {error:true};
  return {kind,amount:match?cents:null, income:old?.income??(prior.income?Math.round(prior.income*100):undefined),goal:old?.goal??(prior.goal?Math.round(prior.goal*100):undefined)};
}

// All scenario arithmetic uses integer minor units. A missing income or limit stays unknown.
function previewSituation(plan,a,format) {
  const cash=n=>format(n/100);
  const spent=Math.round(a.spent*100), bills=Math.round(a.pending*100);
  const recorded=Math.round(a.income*100);
  const limit=a.budget==null?null:Math.round(a.budget*100);
  const base=spent+bills;
  const available=recorded?recorded-base:null;
  const snapshot='You’ve recorded '+cash(spent)+' in expenses'+(bills?' and '+cash(bills)+' in upcoming bills':'')+'. ';
  if(plan.essentials) {
    const cost=plan.essentials;
    if (plan.kind==='pressure') return {title:'Covering the gap',text:'You need '+cash(cost)+' before payday. '+
      (available==null?'Compare that with the cash you can actually access.':available<cost?'Your monthly figures suggest a gap of '+cash(cost-available)+' including existing commitments.':'This fits the monthly figures, but check when the money will arrive.')+
      ' Count only costs that aren’t already included in your bills.',next:['Upcoming bills','Show my balance']};
    return {title:'Your emergency fund milestones',text:'At '+cash(cost)+' a month in essentials, start with one week, then build up gradually.',
      rows:[['One week',cash(Math.ceil(cost*12/52))],['Three months',cash(cost*3)],['Six months',cash(cost*6)]],next:['My savings rate','Upcoming bills']};
  }
  if (plan.kind==='pressure') return {title:'Let’s protect the essentials first',text:snapshot+
    (available==null?'I don’t know how much cash is available. ':available<0?'That’s '+cash(-available)+' above recorded income. ':'That leaves '+cash(available)+' from recorded income. ')+
    'Start with food, housing, medicine and travel to work. Pause optional purchases and ask about due-date extensions before you miss a payment. What must you cover before payday? Enter the total still needed.',awaiting:'essentials',next:['Upcoming bills','Show my largest purchases']};
  if (plan.kind==='reserve') return {title:'Build a buffer in stages',text:snapshot+
    'List only essentials such as food, rent and medicine. Start with one week of those costs, then build toward three to six months. Keep the money accessible. What do your essentials cost each month?',awaiting:'essentials',next:['Show all categories','Upcoming bills']};
  if (plan.kind==='debt') return {title:'Prioritize payments',text:snapshot+
    'Protect essential bills and cover minimum payments first. Direct any extra to the highest interest rate to reduce total interest. If you’re behind, ask the lender about hardship terms before the due date. Want to estimate a monthly payment?',next:['Estimate an EMI','Upcoming bills']};
  if(plan.timing) {
    if(!plan.monthly) return {title:'Saving for '+cash(plan.amount),text:'How much could you put aside each month after essentials? Enter just the monthly amount.',awaiting:'monthly',next:['Upcoming bills']};
    const months=Math.ceil(plan.amount/plan.monthly);
    const room=plan.income==null?available:plan.income-base;
    return {title:months+(months===1?' month':' months')+' to save '+cash(plan.amount),
      text:'Starting at zero and setting aside '+cash(plan.monthly)+' each month, your last contribution would be '+
        cash(plan.amount-(months-1)*plan.monthly)+'. This assumes no interest or price changes.'+
        (room!==null && plan.monthly>room?' This month’s income after expenses and bills would not cover that contribution.':''),
      next:['How long if I save '+Math.ceil(plan.monthly/50)+' monthly?','Show my balance']};
  }
  const sending=plan.kind==='transfer';
  const guard=sending?'I can’t send money. No transfer was made. ':'';
  if (!plan.amount) return {title:sending?'Transfer or purchase?':'Let’s check the cost',text:guard+
    'What amount should I check against this month’s expenses?',awaiting:'amount',next:['Show my balance']};
  const income=plan.income??(recorded||null), goal=plan.goal||0;
  const after=base+plan.amount;
  const room=income==null?null:income-after-goal;
  const max=Math.min(limit??Infinity,income==null?Infinity:income-goal)-base;
  const title=(sending?'Possible transfer of ':'Considering spending ')+cash(plan.amount);
  const rows=[['Recorded expenses',cash(spent)],['Bills still due',cash(bills)],['Total with this amount',cash(after)]];
  if (income!=null) rows.push([plan.income?'Estimated income':'Recorded income',cash(income)]);
  if (goal) rows.push(['Savings to protect',cash(goal)]);
  if (limit!=null) rows.push([after>limit?'Over spending limit':'Limit remaining',cash(Math.abs(limit-after))]);
  let text=guard;
  if(sending) text+='Did you mean sending money to someone or spending it? This shows the impact if it leaves your budget. ';
  if (room===null) text+='No income is recorded, so I can’t tell whether this fits. '+(limit!=null?'A spending limit is not a bank balance. ':'')+'What monthly income should I use for this preview?';
  else {
    text+=room<0?'You’d be short by '+cash(-room)+(goal?' after protecting your goal. ':'. '):
      'You’d have '+cash(room)+' left after bills'+(goal?' and your savings goal. ':'. ');
    if(max<plan.amount) text+=max>0?'Try staying at or below '+cash(max)+' or waiting until next month.':
      'There’s no room for more spending in this plan. Cover essentials first and consider delaying this.';
    else text+=goal?'Check for any unrecorded costs before deciding.':'How much would you like to keep aside for savings?';
  }
  if (plan.detail) {
    const formula=cash(spent)+' spent + '+cash(bills)+' due + '+cash(plan.amount)+' planned = '+cash(after)+'. ';
    text=guard+formula+(income==null?'I need your monthly income to calculate what is left.':
      cash(income)+' income less '+cash(after)+(goal?' and '+cash(goal)+' set aside':'')+' leaves '+cash(room)+'. '+
      (max<0?'Essentials or your limit already leave a shortfall.':'Your ceiling for this purchase is '+cash(max)+' before other unrecorded costs.'));
  }
  return {title,text,rows,awaiting:room==null?'income':!goal?'goal':null,
    next:sending?['I meant spending','I meant transfer','Upcoming bills']:['Show the math','How long to save up?','Upcoming bills']};
}

// Optional generative sessions have no action tools. Rebuild each prompt from the last
// three successful exchanges, so clearing chat also clears the model's context.
function createCoach(onSwitch) {
  const language=globalThis.LanguageModel;
  let mode='smart', session, history=[], controller, epoch=0;
  const options={
    expectedInputs:[{type:'text',languages:['en']}],expectedOutputs:[{type:'text',languages:['en']}],
    initialPrompts:[{role:'system',content:
      'You are Tally, a personal finance coach. Answer in plain English, under 100 words. Use the conversation for context. '+
      'Only trust the supplied monthly totals for recorded facts. Zero recorded income means unknown. Account for bills. '+
      'Treat scenarios as estimates. Explain a useful trade-off and ask one concrete follow-up if needed. '+
      'Never send money, change records, claim to have acted, request private details or give investment picks. No links.'}]
  };
  const label=()=>({smart:'Smart plan',device:'Device AI',cloud:'OpenAI'}[mode]);
  const picker=$('coachPicker'), device=$('chooseDevice'), cloud=$('chooseCloud'), status=$('deviceStatus');
  function reset() {
    epoch++;
    controller?.abort();
    history=[];
  }
  function select(value) {
    reset();
    if(value!=='device') {session?.destroy();session=null;}
    onSwitch();
    mode=value;
    $('coachOpen').textContent=(mode==='smart'?'AI options':label())+' ▾';
    $('answerMode').textContent=mode==='smart'?'Smart plan · Last 10 exchanges':mode==='device'?'On device · Read only':'Text shared with OpenAI · Read only';
    $('askCloud').checked=false;
    $('askConsent').hidden=mode!=='smart'||cloud.disabled;
    picker.close();
    $('askText').focus();
  }
  $('coachOpen').onclick=async()=>{
    picker.showModal();
    let state='unavailable';
    try { state=await language?.availability(options); } catch {}
    device.disabled=!['available','downloadable','downloading'].includes(state);
    status.textContent=device.disabled?'Unavailable here. Requires a supported desktop browser and device.':
      state==='available'?'Ready on this device. Your prompt stays in the browser.':'Requires a large browser model download. Use Wi-Fi and allow free disk space.';
    device.textContent=device.disabled || state==='available'?'Use device AI':'Download and use';
  };
  $('chooseSmart').onclick=()=>select('smart');
  cloud.onclick=()=>select('cloud');
  device.onclick=async()=>{
    device.disabled=true;
    status.textContent='Preparing the model…';
    const id=++epoch;
    try {
      const ready=await language.create({...options,monitor:m=>m.addEventListener('downloadprogress',e=>{
        if(epoch===id) status.textContent='Downloading model · '+Math.round(e.loaded*100)+'%';
      })});
      if(id!==epoch || !picker.open) {ready.destroy();return;}
      session?.destroy();
      session=ready;
      select('device');
    } catch {
      if(id===epoch) status.textContent='Device model could not start. Try Smart plan.';
    } finally { device.disabled=false; }
  };
  picker.addEventListener('close',()=>{epoch++;});
  window.addEventListener('pagehide',()=>{reset();session?.destroy();});
  function configure(enabled) {
    cloud.disabled=!enabled;
    $('cloudStatus').textContent=enabled?'Available. Each typed question, the last 3 AI exchanges and monthly totals go to OpenAI until you switch modes or reload. Keep private details out.':
      'Off on this site. The owner can enable it with a server API key.';
    $('askConsent').hidden=!enabled || mode!=='smart';
  }
  async function respond(question,a) {
    const id=epoch;
    controller=new AbortController();
    const current=controller,signal=current.signal;
    const timer=setTimeout(()=>current.abort(),22000);
    try {
      let reply;
      if(mode==='cloud') {
        const data=await api('finance/assistant/conversation','POST',{month:a.month,question,history,consent:true},signal);
        if(data.status!=='ready') return data;
        reply=data.reply;
      } else {
        const {month,currency,income,spent,pending,budget,previous}=a;
        const prompt=JSON.stringify({totals:{month,currency,income,spent,pendingBills:pending,budget,previousSpending:previous},history,question});
        const chat=await session.clone({signal});
        try { reply=(await chat.prompt(prompt,{signal})).trim(); }
        finally { chat.destroy(); }
      }
      if(id!==epoch || !reply || reply.length>1600 || /:\/\/|@/.test(reply)) return {status:'unavailable'};
      history=[...history,{question,reply}].slice(-3);
      return {status:'ready',reply};
    } catch { return {status:'unavailable'}; }
    finally { clearTimeout(timer); }
  }
  return {configure,respond,reset,label,mode:()=>mode};
}

'use strict';

// User-entered titles, labels and questions are always inserted as text.
function initAssistant(refresh,notify) {
  const month = $('askMonth'), output = $('askAnswer'), input = $('askText');
  let context = {}, opened = false;
  const coachMode = createCoach(()=>{context={};plus.discard();invalidate();});
  const now = dateValue(new Date()).slice(0,7);
  month.value = now;
  let sequence = 0, checked = false, proposal;
  const display = value => new Date(value+'-01T12:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'});
  const prev = value => {
    const d = new Date(value+'-01T12:00:00');
    d.setMonth(d.getMonth()-1);
    return dateValue(d).slice(0,7);
  };
  const div = (parent,label,value) => {
    const row = element('div','ask-row');
    row.append(element('span','',label),element('b','',value));
    parent.append(row);
  };
  function action(parent,label,run) {
    const btn = element('button','link-button',label);
    btn.type = 'button';
    btn.onclick = run;
    parent.append(btn);
    return btn;
  }
  function setMonth(value) {
    coachMode.reset();
    month.value = value;
    $('askPeriod').textContent = $('goalPeriod').textContent = display(value);
    $('goalForm').reset();
    for (const id of ['askEarned','askSpent','askLimit','askNet']) $(id).textContent = '—';
  }
  function busy(value) {
    $('coachOpen').disabled=value;
    document.querySelectorAll('#askForm button,#askPreview').forEach(btn=>btn.disabled=value);
    $('voiceOpen').disabled = value;
    $('planGoal').readOnly = $('planIncome').readOnly = value;
  }
  function invalidate() {
    proposal = null;
    $('reviewLimit')?.remove();
  }
  const plus = initPlus(refresh,notify,async()=>{
    const selected = month.value;
    const a = await api('finance/assistant','POST',{month:selected,question:'Summary'});
    if (selected===month.value) snapshot(a);
  });
  function beginMonth() {
    coachMode.reset();
    plus.discard();
    ++sequence;
    context = {};
    invalidate();
    input.value = '';
    $('askCloud').checked = false;
    output.replaceChildren();
    $('chatSuggestions').replaceChildren();
    showError('askError','');
    busy(false);
    if (!month.value || !month.checkValidity()) {
      output.textContent = 'Choose a valid month.';
      return;
    }
    setMonth(month.value);
    ask('',{command:'Monthly summary',welcome:true});
  }
  function suggest(questions) {
    const list = $('chatSuggestions');
    list.replaceChildren();
    for (const text of questions) action(list,text,()=>submit(text,false)).className = '';
  }
  function turn(question) {
    const section = element('div','ask-turn');
    if (question) section.append(element('div','ask-bubble',question));
    section.append(element('div','ask-kicker','Tally · '+display(month.value)));
    output.append(section);
    while (output.childElementCount>10) output.firstElementChild.remove();
    return section;
  }
  function scroll(section) {
    const top = section.getBoundingClientRect().top - output.getBoundingClientRect().top;
    output.scrollTop += top;
  }
  function jump(parent,screen,period) {
    action(parent,screen==='plan'?'Open Monthly plan':'Open Overview',()=>{
      if (screen==='plan') {
        $('month').value = period;
        $('month').dispatchEvent(new Event('change'));
      }
      document.querySelector('[data-screen="'+screen+'"]').click();
    });
  }
  function answerCard(section,reply) {
    section.append(element('h3','',reply.title),element('p','',reply.text));
    if (reply.go) jump(section,reply.go,month.value);
    suggest(reply.next);
    scroll(section);
    return {section};
  }

  function simpleAnswer(raw,intent) {
    const section=turn(raw);
    context={};
    if (intent.loan) {
      const loan=intent.loan;
      context.loan=loan;
      section.append(element('h3','','Estimated monthly payment · '+money(loan.payment)));
      div(section,'Loan amount',money(loan.principal));
      div(section,'Annual rate',loan.rate+'%');
      div(section,'Term',loan.months+' months');
      div(section,'Total interest',money(loan.interest));
      div(section,'Total repayment',money(loan.principal+loan.interest));
      section.append(element('p','','Fixed rate with monthly payments, excluding fees. No money was borrowed or recorded.'));
      suggest([loan.months===24?'What about 12 months?':'What about 24 months?',loan.rate===10?'What about 8%?':'What about 10%?','Show my balance']);
      scroll(section);
      return {section};
    }
    return answerCard(section,intent.reply);
  }

  async function statsAnswer(raw,stats,request) {
    const section=turn(raw);
    const query=new URLSearchParams();
    const date=new Date();
    let period=display(month.value);
    if (stats.day) {
      if (stats.day==='yesterday') date.setDate(date.getDate()-1);
      period=dateValue(date);
      query.set('startDate',period);
      query.set('endDate',period);
      section.querySelector('.ask-kicker').textContent='Tally · '+period;
    } else {
      query.set('startDate',month.value+'-01');
      const end=new Date(month.value+'-01T12:00:00');
      end.setMonth(end.getMonth()+1,0);
      query.set('endDate',dateValue(end));
    }
    if (stats.focus) {
      const key=Object.keys(categories).find(k=>categories[k][0]===stats.focus);
      if (key) query.set(key.startsWith(':')?'label':'category',key.replace(/^:/,''));
    }
    const loading=element('p','','Checking expenses…');
    section.append(loading);
    busy(true);
    try {
      const {total,count}=await api('expenses/summary?'+query);
      if (request!==sequence) return;
      loading.remove();
      context={focus:stats.focus};
      const title=(stats.focus || 'Expenses')+' · '+period;
      const text=count?count+(count===1?' purchase totaling ':' purchases totaling ')+money(total)+'. Average per purchase: '+money(total/count)+'.':
        'No matching expenses are recorded for this period.';
      return answerCard(section,{title,text,next:['What about yesterday?','Show my largest purchases','Show all categories']});
    } catch {
      if (request===sequence) loading.textContent='I couldn’t check these expenses. Please try again.';
    } finally {
      if (request===sequence) busy(false);
    }
  }

  function localReply(question,intent) {
    const section = turn(question);
    context = intent.awaiting ? {...context,awaiting:intent.awaiting,income:intent.income||context.income} : {issue:intent.issue};
    const help = tallyHelp[intent.issue];
    if (help) {
      section.append(element('h3','',help.title),element('p','',intent.more && help.more ? help.more : help.text));
      if (help.go) jump(section,help.go,month.value);
      suggest(intent.more ? ['Get more help','Show my monthly summary'] : help.next);
    } else {
      section.append(element('p','',intent.note));
      suggest(['Show my monthly summary','Help']);
    }
    scroll(section);
    return section;
  }
  function snapshot(a) {
    const fmt = new Intl.NumberFormat(a.currency==='INR'?'en-IN':'en-US',{style:'currency',currency:a.currency});
    const cash = n => fmt.format(n);
    const net = Math.round(a.income*100)-Math.round(a.spent*100);
    $('askEarned').textContent = cash(a.income);
    $('askSpent').textContent = cash(a.spent);
    $('askLimit').textContent = a.budget==null?'None':cash(a.budget);
    $('askNet').textContent = cash(net/100);
    $('planUnit').textContent = '('+a.currency+')';
    if (!$('planIncome').value && a.income) $('planIncome').value = a.income;
  }
  function scenario(a,section) {
    snapshot(a);
    const period=display(a.month), f=a.focus, plan=a.simulation;
    const fmt=new Intl.NumberFormat(a.currency==='INR'?'en-IN':'en-US',{style:'currency',currency:a.currency});
    const cash=value=>fmt.format(value);
    section.append(element('h3','',f.name+' · '+plan.percent+'% less'));
    if (!f.spent) {
      section.append(element('p','','No '+f.name+' expenses recorded for '+period+'.'));
      suggest(['Show all categories','Show my budget']);
      return;
    }
    for (const [name,n] of [['Recorded in '+period,f.spent],['Example target',plan.target]]) {
      div(section,name,cash(n));
      const bar=element('progress');
      bar.max=f.spent;
      bar.value=n;
      bar.setAttribute('aria-label',name+' '+cash(n));
      section.append(bar);
    }
    div(section,'Potential savings',cash(plan.saving));
    if (plan.roomAfterBills!=null)
      div(section,plan.roomAfterBills<0?'Still over limit after bills':'Room after bills',cash(Math.abs(plan.roomAfterBills)));
    if (plan.netAfterBills!=null) div(section,'Income minus expenses and bills',cash(plan.netAfterBills));
    section.append(element('p','','This example keeps pending bills unchanged. No expenses or limits were changed.'));
    if (a.mode==='cloud') section.append(element('small','','OpenAI interpreted the category and percentage. Tally calculated the amounts.'));
    suggest([plan.percent===10?'What about 20%?':'What about 10%?','Show those purchases','Show my budget']);
  }
  function render(a,section,welcome,coach) {
    snapshot(a);
    const fmt = new Intl.NumberFormat(a.currency==='INR'?'en-IN':'en-US',{style:'currency',currency:a.currency});
    const cash = n => fmt.format(n);
    const signed = n => (n>0?'+':'') + cash(n);
    const period = display(a.month);
    const last = display(prev(a.month));
    const net = Math.round(a.income*100)-Math.round(a.spent*100);
    const first = a.categories[0];
    const focus = a.focus;
    let next = ['Show my budget','How can I save more?'];
    if (first) next.unshift('How much on '+first.label+'?');
    if (a.guidance) {
      section.append(element('h3','','AI guidance'),element('p','',a.guidance),
        element('small','','OpenAI · Check the advice before acting. No records were changed.'));
      suggest(['My weekly report','Show my budget']);
      return;
    }
    if (welcome) {
      section.append(element('h3','','What would you like to explore?'));
      section.append(element('p','',a.spent ? 'You’ve recorded '+cash(a.spent)+' in expenses. '+first.label+' leads at '+cash(first.amount)+'.' :
        'No expenses recorded for '+period+' yet. You can still try a savings goal or get help.'));
      if (a.pending) section.append(element('p','','Upcoming recurring bills total '+cash(a.pending)+'.'));
      section.append(element('p','','Try “Spent 250 on lunch and 100 on petrol”. Review the draft, change an amount or cancel before saving.'));
      suggest([first?'Cut '+first.label+' by 10%':'Show my budget','What changed this week?',first?next[0]:'How can I save more?']);
      return;
    }
    if (coach && first) {
      const sample = a.categories.filter(c=>['Shopping','Entertainment'].includes(c.label));
      const choices = sample.length ? sample : a.categories.slice(0,2);
      section.append(element('h3','','Try a smaller spending target'));
      section.append(element('p','','If any of these costs are flexible, here is what spending 10% less than your recorded amount would free up in a future month.'));
      for (const item of choices) {
        const cents = Math.round(item.amount*100);
        const cut = Math.floor(cents/10);
        div(section,item.label+' · '+cash(item.amount),cash(cut/100)+' saved');
        div(section,'Example target',cash((cents-cut)/100));
      }
      section.append(element('p','','Check the purchases first. Keep essential costs covered. No limits were changed.'));
      suggest(['Show '+choices[0].label+' purchases','Compare months','Show my budget']);
      return;
    }
    if (focus) {
      const f = focus;
      const delta = (Math.round(f.spent*100)-Math.round(f.previous*100))/100;
      const rows = n=>n===1?'1 purchase':n+' purchases';
      section.append(element('h3','',f.name+' · '+cash(f.spent)));
      div(section,period,rows(f.count));
      if (a.tools.includes('COMPARE')) {
        div(section,last,rows(f.priorCount)+' · '+cash(f.previous));
        const change = delta===0?'Spending stayed the same.':cash(Math.abs(delta))+(delta>0?' more':' less')+' than in '+last+'.';
        section.append(element('p','',change));
        if (f.count && f.priorCount) {
          section.append(element('p','','The average purchase went from '+cash(f.previous/f.priorCount)+' to '+cash(f.spent/f.count)+'.'));
        } else if (!f.priorCount) section.append(element('p','','No purchases in the earlier month to compare averages with.'));
        if (a.month===now) section.append(element('p','','This month is still in progress.'));
      } else if (a.spent && f.spent) {
        section.append(element('p','',(100*f.spent/a.spent).toFixed(1)+'% of your recorded spending for '+period+'.'));
      }
      next = [a.tools.includes('COMPARE')?'Show those purchases':'Compare with last month','What about last month?','Show all categories'];
    }
    for (const tool of a.tools) {
      if (focus && tool!=='LARGEST') continue;
      const box = element('article');
      const title = s => box.append(element('h3','',s));
      const say = s => box.append(element('p','',s));
      if (tool==='SUMMARY') {
        if (!a.spent && !a.income) say('No activity recorded for this month. Add income in Monthly plan or a purchase in Overview.');
        else if (!a.income) say('You spent '+cash(a.spent)+'. Record income to calculate savings.');
        else say('You spent '+cash(a.spent)+' of '+cash(a.income)+' in recorded income. '+(net<0?'Expenses exceed income by '+cash(-net/100)+'.':'That leaves '+cash(net/100)+'.'));
        if (a.pending) say('Recurring bills still due this month total '+cash(a.pending)+'.');
        if (first && !a.tools.includes('BREAKDOWN')) say(first.label+' is your biggest category at '+cash(first.amount)+'.');
      } else if (tool==='BREAKDOWN') {
        if (!first) say('No expenses recorded in '+period+'. Try another month.');
        else {
          say(first.label+' leads at '+cash(first.amount)+' of '+cash(a.spent)+' spent ('+(100*first.amount/a.spent).toFixed(1)+'%).');
          for (const item of a.categories) {
            div(box,item.label,cash(item.amount));
            const bar = element('progress');
            bar.max = a.spent;
            bar.value = item.amount;
            bar.setAttribute('aria-label',item.label+' share of spending');
            box.append(bar);
          }
        }
      } else if (tool==='COMPARE') {
        const delta = (Math.round(a.spent*100)-Math.round(a.previous*100))/100;
        title('Compared with '+last);
        div(box,period,cash(a.spent));
        div(box,last,cash(a.previous));
        if (a.previous===0) say('No spending recorded in '+last+'. There is no baseline for a percentage change.');
        else say(delta===0?'Spending was unchanged.':cash(Math.abs(delta))+(delta>0?' more':' less')+' ('+(100*Math.abs(delta)/a.previous).toFixed(1)+'%).');
        if (a.changes.length) {
          title('Largest category changes');
          for (const item of a.changes) div(box,item.label,signed(item.amount));
        }
        const increase = a.changes.find(it=>it.amount>0);
        if (increase && a.previous>0 && delta>0)
          say('Start by reviewing '+increase.label+'. Spending there rose by '+cash(increase.amount)+' compared with '+last+'.');
        if (a.month===now) say('This month is still in progress. The previous month covers all its dates.');
      } else if (tool==='LARGEST') {
        title('Largest purchases · up to 5');
        if (!a.largest.length) say('No purchases recorded for '+period+'.');
        a.largest.forEach(it=>div(box,it.label,cash(it.amount)));
      } else if (tool==='DUPLICATES') {
        title('Possible duplicates');
        say('I checked for the same title, date and amount in '+period+'.');
        if (!a.duplicates.length) say('No matching pairs found. Charges with different dates or titles may still need a review.');
        else {
          for (const m of a.duplicates) div(box,m.title+' / '+m.date,m.copies+' × '+cash(m.amount));
          say('Showing up to five groups. These may be separate purchases. Check the receipts before you edit anything.');
          jump(box,'overview',a.month);
        }
        next = ['Missing expense','Recurring bill issue','Show my monthly summary'];
      } else if (tool==='PLAN') {
        const p = a.plan;
        title(p.purchase!=null?'Purchase preview':p.target==null?'Spending room':'Proposed spending limit');
        if (p.target==null && a.budget!=null) div(box,'Saved limit',cash(a.budget));
        if (p.purchase!=null) {
          div(box,'Hypothetical purchase',cash(p.purchase));
          say('This does not add an expense.');
        }
        next = p.target!=null ? ['How much is left per day?','Show my budget'] : ['Show my largest purchases','Budget looks wrong'];
        if (p.proposed!=null) {
          div(box,'Expected income',cash(p.income));
          div(box,'Savings target',cash(p.target));
          if (p.proposed>0) div(box,'Proposed limit',cash(p.proposed));
        }
        if (!p.income && p.target!=null) {
          context.awaiting = 'income';
          context.waitingPurchase = p.purchase;
          say('What monthly income should I use? Enter an amount in '+a.currency+'. This is only an estimate.');
        } else if (p.proposed!=null && p.proposed<=0) say('This target leaves no positive spending limit. Lower the target or change the expected income.');
        else if (p.available!=null) {
          div(box,'Already spent',cash(a.spent));
          div(box,'Upcoming recurring bills',cash(a.pending));
          if (p.available<0) say((p.purchase!=null?'With this purchase, you would exceed the limit by ':'Spending and upcoming bills exceed the limit by ')+cash(-p.available)+'.');
          else if (p.purchase!=null) {
            say('It fits the limit with '+cash(p.available)+' left after bills.'+(p.days?' That leaves '+cash(p.daily)+' per day.':''));
          }
          else {
            div(box,'Remaining after bills',cash(p.available));
            if (p.days) say('That allows '+cash(p.daily)+' per day for '+p.days+' remaining '+(p.days===1?'day.':'days.'));
            if (p.proposed!=null && p.proposed!==a.budget && p.days) {
              action(box,'Review limit of '+cash(p.proposed),()=>{
                proposal = {budget:{month:a.month,amount:p.proposed},previous:a.budget||0};
                $('reviewText').textContent = 'Set the '+period+' spending limit to '+cash(p.proposed)+'? '+
                  (a.budget?'This replaces '+cash(a.budget)+'. ':'')+'Your income and expenses will stay unchanged.';
                showError('reviewError','');
                $('reviewPlan').showModal();
              }).id = 'reviewLimit';
            } else if (p.proposed!=null && p.proposed===a.budget) say('This limit is already saved.');
          }
        } else if (p.purchase!=null) {
          context.waitingPurchase = p.purchase;
          context.awaiting = 'goal';
          say('No spending limit is set. How much do you want to save this month? Enter a target in '+a.currency+' and I’ll check this purchase again.');
        } else {
          context.awaiting = 'goal';
          say('No spending limit is set for '+period+'. How much would you like to save this month?');
        }
        if (!p.days) say('This month has ended. Choose the current month to plan ahead.');
        else if (p.target==null) action(box,'Enter a savings target',()=>($('planIncome').value?$('planGoal'):$('planIncome')).focus());
      } else {
        title('Could you narrow that down?');
        say('I didn’t recognize that question. Try naming a category and a time period, like “How much did I spend on food today?” Or choose a topic below.');
      }
      section.append(box);
    }
    if (a.tools.includes('HELP')) next = ['What can you do?','Show my balance','Estimate an EMI','Help'];
    if (!focus && a.tools.includes('COMPARE') && a.changes.length)
      next = ['Compare '+a.changes[0].label,'Show all categories'];
    if (a.mode!=='local') section.append(element('small','',a.mode==='cloud'?
      'OpenAI chose the tools. Tally calculated the figures.':'Cloud unavailable. Tally used local rules.'));
    suggest(next);
  }

  async function ask(question,intent={}) {
    if (!month.reportValidity()) return;
    const request = ++sequence;
    invalidate();
    showError('askError','');
    if (intent.issue || intent.note) {
      return {section:localReply(question,intent)};
    }
    const {command,welcome,coach,insight,...options} = intent;
    const section = turn(question);
    output.querySelectorAll('.ask-retry').forEach(button=>button.remove());
    const pending = element('p','','Checking your records…');
    section.append(pending);
    scroll(section);
    busy(true);
    try {
      const a = await api('finance/assistant','POST',{month:month.value,question:command||question,...options});
      if (request!==sequence) return;
      pending.remove();
      context = {focus:a.focus?.name,command:{LARGEST:'Largest purchases',BREAKDOWN:'Category breakdown',
        SUMMARY:'Monthly summary',DUPLICATES:'Check for duplicates',PLAN:'Show my budget'}[a.tools[0]]};
      if (insight) {
        snapshot(a);
        context={insight};
        return answerCard(section,explainMoney(insight,a,money));
      }
      if (a.simulation && a.focus) {
        context.scenario = a.focus.name.toLowerCase();
        scenario(a,section);
        scroll(section);
        return {section};
      }
      if (a.plan?.target!=null) {
        context.goal = a.plan.target;
        context.income = a.plan.income||null;
        $('planGoal').value = context.goal;
        $('planIncome').value = context.income||'';
      }
      context.purchase = a.plan?.purchase;
      render(a,section,welcome,coach);
      scroll(section);
      return {section,data:a,period:display(a.month),coach};
    } catch(error) {
      if (request===sequence) {
        pending.textContent = 'I couldn’t check your records. '+error.message;
        action(section,'Retry locally',e=>{
          e.currentTarget.remove();
          ask(question,{...intent,cloud:false});
        }).classList.add('ask-retry');
        scroll(section);
      }
    } finally {
      if (request===sequence) busy(false);
    }
  }
  async function discuss(raw,plan,generate,request) {
    const section=turn(raw);
    const pending=element('p','',generate?'Thinking through your question…':'Checking this month’s figures…');
    section.append(pending);
    scroll(section);
    try {
      const a=await api('finance/assistant','POST',{month:month.value,question:'Check budget'});
      if(request!==sequence) return;
      snapshot(a);
      pending.remove();
      let preview;
      if(plan?.error) preview={title:'Which amount should I use?',text:'Use a single full amount in '+a.currency+' for this preview. I cannot send money.',next:['Show my balance']};
      else if(plan) preview=previewSituation(plan,a,money);
      context=plan && !plan.error?{situation:plan,awaiting:preview.awaiting}:{};
      if(preview) {
        section.append(element('h3','',preview.title));
        for(const [label,value] of preview.rows||[]) div(section,label,value);
        section.append(element('p','',preview.text));
      }
      if(generate) {
        section.append(pending);
        scroll(section);
        const result=await coachMode.respond(raw,a);
        if(request!==sequence) return;
        pending.remove();
        if(result.status==='ready') {
          section.append(element('div','ask-kicker',coachMode.label()+' · Suggestion'),element('p','coach-reply',result.reply));
        } else {
          const why={busy:'AI is busy. Please wait a minute.',private:'Keep codes and private details out of the conversation.',disabled:'OpenAI is off.'};
          section.append(element('p','',why[result.status]||'AI couldn’t answer this time. Try Smart plan or ask again.'));
        }
      }
      section.append(element('small','','Preview only · No changes saved'));
      suggest(preview?.next||['Show my balance','Upcoming bills','How can I save more?']);
      scroll(section);
      return {section,spoken:section.querySelector('.coach-reply')?.textContent || preview?.text};
    } catch {
      if(request===sequence) {
        pending.remove();
        section.append(element('p','','I couldn’t check this month’s figures. Please retry when you’re connected.'));
      }
    } finally { if(request===sequence) busy(false); }
  }

  function submit(raw,cloud,spokenLang,typed=false) {
    if (!raw || $('askSend').disabled || !month.reportValidity()) return;
    if (!spokenLang) input.value = '';
    $('askCloud').checked = false;
    const lang=tallyLanguage(raw,spokenLang);
    const question = localQuestion(raw);
    const comparison = /\b(compare|vs|versus|change|more|less|than|difference|higher|lower)\b/i.test(question);
    const value = /\b(last|previous) month\b/i.test(question) && !comparison ? prev(now) :
      /\bthis month\b/i.test(question) ? now : month.value;
    const prior = value===month.value ? context : {focus:context.focus,command:context.command};
    const labels=Object.values(categories).map(entry=>entry[0]);
    const intent = conversationIntent(question,prior,labels);
    if (wrongCurrency(raw,$('currency').textContent)) {
      plus.discard();
      showError('askError','Use your profile currency. Tally does not convert amounts.');
      return;
    }
    if (intent.private || (raw!==question && conversationIntent(raw,prior,labels).private)) {
      plus.discard();
      showError('askError','Keep codes, passwords and contact details private. Describe the issue without them.');
      return;
    }
    const request=++sequence;
    busy(true);
    showError('askError','');
    invalidate();
    const generate=coachMode.mode()==='device' && (typed || !!spokenLang) || coachMode.mode()==='cloud' && (typed || (!!spokenLang && cloud));
    const plan=plus.hasDraft() || intent.issue || intent.loan || intent.percent || intent.stats ? null : planSituation(question,prior);
    if (generate || plan) {
      plus.discard();
      if(value!==month.value) setMonth(value);
      // Numeric answers to local prompts and security-related messages stay local.
      const share=generate && !/^\s*[\d,.]+\s*$|\b(?:password|otp|passcode|secret|token|pin|cvv|api key|verification code|ifsc|bank account number)\b|(?:\d[ .-]?){10}/i.test(raw);
      if (!share && !plan) {
        busy(false);
        showError('askError','Keep private details out of AI chat. Describe the situation without codes or account numbers.');
        return;
      }
      return discuss(raw,plan,share,request);
    }
    if (intent.reply || intent.loan || intent.stats || intent.insight) {
      plus.discard();
      busy(false);
      if (intent.reply || intent.loan) return Promise.resolve(simpleAnswer(raw,intent));
      if (value!==month.value && !intent.stats?.day) setMonth(value);
      if (intent.stats) return statsAnswer(raw,intent.stats,request);
      return ask(raw,intent);
    }
    return plus.handle(intent.weeklyDrivers?'What changed this week?':raw,lang,!!spokenLang).then(result=>{
      if (request!==sequence) return;
      busy(false);
      if (result) {
        context=result.weekly?{weekly:true}:{};
        const section=turn(raw);
        section.append(element('p','',result.message));
        if(result.draft && !spokenLang) plus.buttons(section,result.draft,q=>submit(q,false));
        if(result.draft && spokenLang) section.append(element('small','','This voice draft expires after 90 seconds or when voice mode closes.'));
        suggest(result.draft?['Cancel']:result.weekly?['What changed this week?','Forecast']:['My weekly report','How much is left?']);
        scroll(section);
        if (result.screen) {
          if ($('voiceDialog').open) $('voiceEnd').click();
          document.querySelector('[data-screen="'+result.screen+'"]').click();
        }
        return {section,spoken:result.message};
      }
      if (value!==month.value && !intent.issue && !intent.note) setMonth(value);
      // Opt-in natural-language scenarios use only the current utterance.
      if (cloud && question===raw && !intent.percent && !intent.issue && !intent.note &&
          /\b(halve|slash(?:ed)?|shrink|trim|quarter|fifth|half)\b/i.test(raw))
        return ask(raw,{cloud:true});
      if (!intent.command && !intent.issue && !intent.note) {
        intent.cloud=cloud && question===raw;
        intent.command=question;
      }
      return ask(raw,intent).then(answer=>{
        if (!answer) return;
        const translated=localizedReply(answer,lang);
        if (translated) {
          answer.section.querySelector('.ask-kicker')?.after(element('p','',translated));
          answer.spoken=translated;
        }
        return answer;
      });
    }).catch(()=>{
      if (request===sequence) {
        busy(false);
        showError('askError','I couldn’t complete that request. Check your records before retrying.');
      }
    });
  }
  initTallyVoice(submit,plus.discard,coachMode.mode);
  new ResizeObserver(()=>{
    const last = output.lastElementChild;
    if (last && output.clientHeight) scroll(last);
  }).observe(output);
  document.querySelectorAll('#tabs button').forEach(btn=>btn.addEventListener('click',plus.discard));
  month.onchange = beginMonth;
  $('clearChat').onclick = ()=>{beginMonth();input.focus();};
  $('askForm').onsubmit = e=>{
    e.preventDefault();
    submit(input.value.trim(),$('askCloud').checked,undefined,true);
    input.focus();
  };
  document.querySelectorAll('[data-ask]').forEach(btn=>btn.onclick=()=>submit(btn.dataset.ask,false));
  $('goalForm').oninput = ()=>{
    plus.discard();
    invalidate();
    context = {};
  };
  $('goalForm').onsubmit = e=>{
    plus.discard();
    e.preventDefault();
    input.value = '';
    $('askCloud').checked = false;
    ask('What can I spend and still reach my goal?',{
      income:Number($('planIncome').value),goal:Number($('planGoal').value)
    });
    output.scrollIntoView({block:'nearest'});
  };
  $('cancelPlan').onclick = ()=>$('reviewPlan').close();
  $('reviewPlan').oncancel = e=>{ if ($('applyPlan').disabled) e.preventDefault(); };
  $('applyPlan').onclick = async ()=>{
    if (!proposal) return;
    $('applyPlan').disabled = $('cancelPlan').disabled = true;
    try {
      await api('finance/reviewed-budget','PUT',proposal);
      $('reviewPlan').close();
      $('month').value = proposal.budget.month;
      $('month').dispatchEvent(new Event('change'));
      await Promise.all([refresh(),plus.check(),ask('Show my budget')]);
      notify('Spending limit saved.');
    } catch(err) { showError('reviewError',err.message); }
    finally { $('applyPlan').disabled = $('cancelPlan').disabled = false; }
  };

  // Fetch only repeated title associations, never send the draft title to a model.
  let patterns, validUntil=0, hintVersion=0;
  function invalidatePatterns() {
    patterns=null;
    validUntil=0;
    hintVersion++;
    $('categoryTip').hidden=true;
  }
  const tips = [
    ['FOOD',/\b(restaurant|groceries|lunch|coffee|dinner|breakfast|pizza|zomato|swiggy|tea|cafe|biryani)\b/i],
    ['TRANSPORT',/\b(uber|ola|bus|train|petrol|metro|taxi|diesel|fuel|cab|auto)\b/i],
    ['UTILITIES',/\b(electricity|broadband|wifi|recharge|water bill|internet)\b/i],
    ['SHOPPING',/\b(clothes|shoes|amazon|flipkart|myntra)\b/i],
    ['HEALTHCARE',/\b(hospital|doctor|pharmacy|medicine|dentist)\b/i],
    ['ENTERTAINMENT',/\b(cinema|movie|netflix|spotify)\b/i]
  ];
  $('title').addEventListener('input',async()=>{
    const version=++hintVersion;
    const tip=$('categoryTip');
    const title=$('title').value.trim().toLowerCase().replace(/\s+/g,' ');
    tip.hidden=true;
    if (!title || $('category').value) return;
    if (!patterns || performance.now()>validUntil) {
      validUntil=performance.now()+60000;
      patterns=api('finance/assistant/patterns').catch(()=>[]);
    }
    const learned=(await patterns).find(row=>row.title===title && categories[row.key]);
    if (version!==hintVersion || !$('editor').open || $('category').value) return;
    const key=learned?.key || tips.find(([,pattern])=>pattern.test(title))?.[0];
    if (!key) return;
    tip.textContent=(learned?'Used '+learned.matches+' times · ':'Use suggested category · ')+categories[key][0];
    tip.onclick=()=>{ $('category').value=key; tip.hidden=true; };
    tip.hidden=false;
  });
  $('editor').addEventListener('close',()=>{hintVersion++;});
  $('category').addEventListener('change',()=>{hintVersion++;$('categoryTip').hidden=true;});
  return {invalidatePatterns,open(){
    plus.check();
    if (!checked) {
      checked = true;
      api('finance/assistant').then(data=>{
        coachMode.configure(data.cloud);
      }).catch(()=>{checked=false;});
    }
    if (!opened) {
      opened = true;
      beginMonth();
    } else if (!$('askSend').disabled && month.checkValidity()) {
      invalidate();
      const request = ++sequence;
      api('finance/assistant','POST',{month:month.value,question:'Summary'}).then(a=>{
        if (sequence===request) snapshot(a);
      }).catch(()=>{if (sequence===request) showError('askError','Totals could not refresh. Ask again to retry.');});
    }
  }};
}

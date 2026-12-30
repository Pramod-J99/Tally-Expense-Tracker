'use strict';

// Resolve short follow-ups in this tab. No transcript is sent to the API.
const tallyHelp = {
  menu: {
    title:'What went wrong?',
    text:'I can guide you through common issues. Keep codes, passwords and account details private.',
    next:['OTP not arriving','Missing expense','Recurring bill issue','Budget looks wrong','Site is slow','Export expenses']
  },
  otp: {
    title:'Missing reset code',
    text:'Check the email used to register, including spelling. Look in Spam and Promotions. Wait 60 seconds before requesting a fresh code from Forgot password. Use only the newest code within 10 minutes.',
    more:'After five failed attempts, request a new code. If nothing arrives, tell the site owner the time of the attempt and any error message. They can check delivery logs. Never send a code or your password.',
    next:['Still not working','Code expired']
  },
  login: {
    title:'Sign-in problems',
    text:'Check your email spelling and Caps Lock. If you reset the password, sign in again with the new password on every device. A reset ends earlier sessions.',
    more:'If a fresh sign-in fails, try Forgot password from the sign-in page. If the site shows a gateway error, check the site loading steps.',
    next:['OTP not arriving','Site is slow','Export expenses']
  },
  missing: {
    title:'Find a missing expense',
    text:'In Overview, clear the search field and choose All categories and All time. Search for part of the title. Check the date on the receipt, especially near a month boundary.',
    more:'Check that you signed in to the same account on the same site. A local copy and the live site can use separate databases. Refresh before adding it again to avoid duplicates.',
    go:'overview',next:['Still missing','Check for duplicates']
  },
  recurring: {
    title:'Check the next charge',
    text:'Open Monthly plan and check the next date. Monthly expenses post on India time. A rule for the 31st uses the last available day in a shorter month, then returns to the 31st when possible.',
    more:'Backdated rules can post several earlier charges. A sleeping server catches up after it starts. Check the dates in Overview and look for a manually entered copy before changing a rule.',
    go:'plan',next:['Still not working','Check for duplicates']
  },
  budget: {
    title:'Reconcile your budget',
    text:'Monthly plan subtracts recorded expenses from the saved limit. Ask Tally also reserves upcoming recurring bills. Check the selected month and compare the two amounts.',
    more:'A draft savings goal only changes the preview. Check the saved limit in Monthly plan. Changing the displayed currency does not convert existing amounts.',
    go:'plan',next:['Show my budget','Still not working']
  },
  slow: {
    title:'Site slow or showing 502?',
    text:'The free server can pause when idle. Give it a few minutes and refresh once. After a failed save, check Overview before submitting again.',
    more:'If the error persists, report the time and request ID to the site owner. A 502 can also mean a failed startup. I cannot see live hosting logs.',
    next:['Still not working','Missing expense']
  },
  export: {
    title:'Download a report',
    text:'In Overview, choose the date range. Narrow the results using the category filter or search, then select PDF or Excel above the table. The export includes all matching expenses across pages.',
    more:'If the file is empty, check the date range and clear the category filter. If your browser blocked a download, review the downloads panel before trying again.',
    go:'overview',next:['Still not working','Missing expense']
  },
  expired: {
    title:'Expired or invalid code',
    text:'Use the latest reset email for the same account. Codes expire after 10 minutes or five failed attempts. Wait 60 seconds before requesting another one.',
    next:['OTP not arriving']
  }
};

// Fixed grammar prevents an ambiguous reduction from becoming a budget or an expense.
function cutIntent(q,context,labels) {
  const text=q.replace(/[?.!]+$/,'').replace(/\s+/g,' ');
  const follow=text.match(/^(?:what about |how about |try |instead )?(\d{1,3})\s*(?:%|percent|per cent)$/);
  const cut=text.match(/^(?:what if (?:i |we )?)?(?:cut|reduce|lower) (?:my )?(.+?) (?:by )?(\d{1,3})\s*(?:%|percent|per cent)$/);
  const less=text.match(/^(?:what if i )?spend (\d{1,3})\s*(?:%|percent|per cent) less on (.+)$/);
  if (!cut && !less && !follow) return null;
  const percent=Number(cut?.[2] ?? less?.[1] ?? follow[1]);
  const name=(cut?.[1] ?? less?.[2])?.replace(/ spending$/,'') ?? context.scenario;
  const focus=labels.find(label=>label.toLowerCase()===name);
  if (!focus || percent<1 || percent>100)
    return {note:'Choose one category and a whole percentage from 1 to 100. Try “Cut food by 15%”.'};
  return {focus,command:'Category breakdown',percent};
}

function conversationIntent(text, context, labels) {
  const q = text.toLowerCase().trim().replace(/\.$/,'');
  const issue = key => ({issue:key});
  const numericReply = context.awaiting && /^(?:inr|usd|rs\.?|₹|\$)?\s*\d[\d,]*(?:\.\d{1,2})?$/.test(q);
  if ((!numericReply && /^\d{4,8}$/.test(q)) || /@|\b(?:password|secret|passcode|token|pin|otp|verification code|api key)\s*(?:is|=|:)?\s*\S*\d|\b\d{12,}\b|\bsk-[\w-]{8,}/.test(q))
    return {private:true};
  const specific=moneyQuestion(q,context,labels);
  if (specific) return specific;
  const scenario=cutIntent(q,context,labels);
  if (scenario) return scenario;
  if (/\b(?:cut|reduce|lower)\b/.test(q) && /%|\bper ?cent\b/.test(q))
    return {note:'Use one category and a whole percentage, for example “Cut food by 20%”.'};
  if (context.weekly && /^(?:why|why is that|what changed|explain|which categories)[?.!]*$/.test(q))
    return {weeklyDrivers:true};
  if (/\b(export|excel|xlsx|pdf|download)\b/.test(q)) return issue('export');
  if (context.issue && /\b(still|again|doesn.t work|didn.t work|did not work|what next|no luck)\b/.test(q))
    return {issue:context.issue,more:true};
  if (/\b(expired|invalid|wrong) (otp|code)\b|code expired/.test(q)) return issue('expired');
  if (/\b(otp|reset|verification code|forgot password|email|code)\b/.test(q)) return issue('otp');
  if (/\b(login|log in|sign ?in|password|session)\b/.test(q)) return issue('login');
  if (/\b(502|gateway|slow|loading|offline|unavailable)\b/.test(q)) return issue('slow');
  if (/\b(recurring|monthly bill|subscription|autopay)\b/.test(q) && !/duplicates?/.test(q)) return issue('recurring');
  if (/\b(budget|limit)\b/.test(q) && /wrong|incorrect|issue|mismatch|doesn.t|not working/.test(q)) return issue('budget');
  if (/missing|disappeared|can.t find|not showing|cannot find|lost expense|not visible/.test(q)) return issue('missing');
  if (/^(hi|hello|hey|help|get more help|support|i need help)\b[!?. ]*$|problem|troubleshoot|issue/.test(q)) return issue('menu');
  if (/^(thanks|thank you|ok|okay|got it)[!?. ]*$/.test(q)) return {note:'You’re welcome. What would you like to check next?'};
  if (/\b(delete|remove|transfer|invest|send money|change my|edit|update|add an? expense)\b/.test(q))
    return {note:'I can review records and preview a spending limit. To edit expenses, use Overview. I cannot move money.'};
  if (/\b(week\w*|year\w*|yesterday|today|january|february|march|april|may|june|july|august|september|october|november|december)\b/.test(q))
    return {note:'I work with one calendar month at a time. Use the month picker above, or open Overview to apply exact dates.'};
  if (/\b(duplicates?|duplicated|twice|double charged|double entries)\b/.test(q)) return {command:'Check for duplicates'};

  // Reject ambiguous amounts, percentages and magnitudes instead of guessing a financial value.
  const amount = String.raw`\s*(?:inr|rs\.?|usd|₹|\$)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?![\d.,%a-z])`;
  const read = verb => {
    const match = q.match(new RegExp('\\b(?:'+verb+')'+amount));
    if (!match || !/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/.test(match[1])) return null;
    const value = Number(match[1].replaceAll(',',''));
    return value>0 && value<=9999999999.99 ? value : null;
  };
  if (/\d\s*(?:%|k\b|lakh|thousand|million)/.test(q)) return {note:'Please use the full amount in your account currency, for example “save 2000”.'};
  const reply = numericReply ? read('') : null;
  if (numericReply && !reply) return {note:'Use a positive amount with at most two decimal places.'};
  if (reply && context.awaiting==='purchase')
    return {command:'Check budget',purchase:reply,...(context.goal!=null?{goal:context.goal,income:context.income}:{})};
  const income = (context.awaiting==='income' && reply) || read('earn|income(?: is)?|salary(?: is)?');
  const saving = (context.awaiting==='goal' && reply) || read('save|savings target(?: is)?|goal(?: is)?|save another|save an extra');
  const extra = /more|extra|another|increase|less|reduce/.test(q);
  const delta = extra && (saving || (context.goal!=null ? read('what if|how about|another|by|add|increase by|reduce by') : null));
  const purchase = read('afford(?: a| an)?|buy(?: a| an)?|spend(?: another)?|purchase of|for|costs?');
  if (purchase && /\b(afford|buy|purchase|what if i spend|can i spend|costs?)\b/.test(q))
    return {command:'Check budget',purchase,...(context.goal!=null?{goal:context.goal,income:context.income}:{})};
  if (income && !saving && context.goal==null)
    return {awaiting:'goal',income,note:'How much would you like to save this month? Enter an amount in your account currency.'};
  if (extra && (saving || delta) && context.goal==null)
    return {note:'What is your starting target? Try “I earn 30000 and want to save 8000”, then ask about saving more.'};
  if (saving || delta || (income && context.goal!=null)) {
    const goal = delta ? (Math.round(context.goal*100)+(/less|reduce/.test(q)?-1:1)*Math.round(delta*100))/100 : saving ?? context.goal;
    if (goal<0 || goal>9999999999.99) return {note:'That target is outside the supported range. Enter the new target in Plan my savings.'};
    return {command:'Plan my budget',goal,income:income||context.income||null,
      ...(context.waitingPurchase?{purchase:context.waitingPurchase}:{})};
  }
  if (/\b(afford|buy|can i spend)\b/.test(q) && !/daily|how much/.test(q))
    return {awaiting:'purchase',note:'Tell me the purchase amount, for example “Can I afford 1500?” I’ll use your draft goal or saved spending limit.'};
  if (context.goal!=null && /daily|per day|how much.*left|remaining/.test(q))
    return {command:'Plan my budget',goal:context.goal,income:context.income,purchase:context.purchase};

  if (/\b(save more|cut back|spending tips|savings tips|reduce spending|reduce expenses|spend less|where can i save)\b/.test(q))
    return {command:'Category breakdown',coach:true};
  const words = ' '+q.replace(/[^\p{L}\p{N}]+/gu,' ')+' ';
  const named = labels.filter(name=>{
    const normalized = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    return normalized && words.includes(' '+normalized+' ');
  });
  const compare = /\b(why|change\w*|increas\w*|decreas\w*|compare|versus|vs|higher|lower|more|less|difference|went up|go up|go down)\b/.test(q);
  const rows = /\b(purchases?|transactions?|receipts?|biggest|largest|items?|list them|show them)\b/.test(q);
  const follow = compare || rows || /\b(what about|how about|that|those|there|it|last month|this month|previous month|break it down)\b/.test(q);
  const focus = named.length===1 ? named[0] : !named.length && follow && !/\b(all|overall|total|categories|summary|budget)\b/.test(q) ? context.focus : null;
  if (focus) return {focus,command:rows?'Largest purchases':compare?'Compare':'Category breakdown'};
  if (compare && !named.length && /^(?:why|what changed)[?!.]*$|\b(?:that|it|went up|go up|go down|increased|decreased)\b/.test(q)) return {command:'Compare'};
  if (rows && !named.length && !compare) return {command:'Largest purchases'};
  if (/^(and |what about |how about )?(last|previous|this) month[ ?.]*$/.test(q)) return {command:context.command||'Monthly summary'};
  return {};
}

// These questions are handled locally. Only read-only summary queries reach Tally.
function moneyQuestion(text,context,labels) {
  const q=text.trim().toLowerCase().replace(/[?!.]+$/,'').replace(/\s+/g,' ');
  const answer=(title,text,next,go)=>({reply:{title,text,next,go}});
  const insight=kind=>({insight:kind,command:'Monthly summary'});
  if (/^(?:hey |hi |hello )?(?:tally[ ,]+)?(?:what (?:can|do) (?:u|you) (?:do|help(?: me)? with)|what can i ask(?: you)?|what are your (?:features|skills)|how can (?:u|you) help(?: me)?|who are (?:you|u)|show (?:me )?examples)\b/.test(q))
    return answer('What I can help with',
      'I can check your spending, explain a negative balance, estimate a loan payment or preview a savings target. Try “Spent 250 on lunch” to draft an expense. I only save it after you confirm.',
      ['What did I spend today?','Why is my balance negative?','Estimate an EMI','How can I save more?']);
  if (/^(?:hi|hey|hello|good (?:morning|afternoon|evening))(?: tally)?$/.test(q))
    return answer('Hello!','Are you checking a purchase, planning the month or trying to fix something?',
      ['What can you do?','Show my budget','Help']);
  if (/\b(?:calculate|calculator|split (?:a |the |my )?bill)\b/.test(q) && !/\b(?:loan|emi|interest|income|budget|expenses?|savings?)\b/.test(q))
    return answer('Quick calculator','Open Calculator in Overview, or tap the calculator beside Amount in the expense form. For a shared bill, divide the total by the number of people. Use amount fills the draft for you to review.',
      ['Show my largest purchases','How do I add an expense?'],'overview');
  if (/\b(?:how (?:do|can|should) i|how to|where (?:do|can) i)\b.*\b(?:enter|log|record|add|create|edit|delete|remove|set|change)\b/.test(q)) {
    if (/\b(?:income|salary|budget|limit|bill|recurring)\b/.test(q))
      return answer('Monthly plan','Select a month in Monthly plan. Record income there, set the spending limit or add a recurring expense with its next due date.',
        ['Show my budget','Upcoming bills'],'plan');
    if (/\b(?:expense|expenses|purchase|transaction)\b/.test(q))
      return answer('Manage an expense','Use Add expense in Overview to enter a title, amount, date and category. For an existing entry, use its pencil to edit it or its trash button to review a deletion.',
        ['Split a bill','Missing expense'],'overview');
  }
  if (/\b(?:how (?:can|do|should) i save (?:some )?money|saving as a student|save on a tight budget|how to save money|tips for saving|how (?:do i|to) start budgeting)\b/.test(q))
    return answer('Start with one change','List essentials and bills before choosing a savings target. Review the largest flexible category, then test a small cut. If your income varies, plan around a lower-income month and check your weekly spending.',
      ['How can I save more?','My weekly report','What is my savings rate?']);
  if (/\b(?:emergency fund|rainy day|emergency savings)\b/.test(q))
    return answer('Start an emergency fund','Add up essential rent, food, transport, medicine and minimum debt payments. Start with a small buffer, then build toward a month of essentials. Keep this money accessible and separate from regular spending.',
      ['How can I save more?','My savings rate','Show my budget']);
  if (/\b(?:pay (?:off|down)|clear|repay|manage|reduce)\b.*\b(?:debts?|loans?|credit cards?)\b/.test(q))
    return answer('Plan repayments','List each balance, interest rate and due date. Cover essentials and minimum payments first. Applying any extra to the highest interest rate usually reduces interest costs. Contact the lender before a missed payment if you are short.',
      ['Estimate an EMI','Upcoming bills','Show my balance']);
  if (/\b(?:what (?:is|does)|explain|meaning of)\b.*\b(?:interest|emi|apr)\b/.test(q))
    return answer('Loan costs','An EMI is a regular monthly payment that covers principal and interest. The interest rate is the cost of borrowing. APR can include fees, so compare the total repayment as well as the monthly amount.',
      ['Estimate an EMI','How do I repay debt?']);
  const loanFollow=context.loan && /^(?:what about |how about |try |instead )?\d+(?:\.\d+)?\s*(?:%|percent|months?|years?)$/.test(q);
  if (loanFollow || /\b(?:borrow(?:ing)?|lend|loans?|emi|credit|lend me|can i get (?:some )?money)\b/.test(q)) {
    const loan=loanEstimate(q,loanFollow?context.loan:null);
    if (loan) return {loan};
    if (/\b(?:borrow|lend|can i get (?:some )?money)\b/.test(q) && !/\d/.test(q)) return insight('borrow');
    return answer('Estimate a loan payment','I can estimate a fixed monthly payment. Enter the amount in your profile currency, the annual interest rate and the term. For example, “EMI 10000 at 12% for 12 months”. I can’t lend or approve money.',
      ['EMI 10000 at 12% for 12 months','What is an EMI?','Show my balance']);
  }
  if (/^(?:why|why is that|explain|how come)$/.test(q) && context.insight) {
    if (context.insight==='balance' || context.insight==='rate') return insight('explain');
    if (context.insight==='borrow') return insight('balance');
    if (context.insight==='spend') return {command:'Category breakdown'};
  }
  const matches=labels.filter(name=>(' '+q.replace(/[^\p{L}\p{N}]+/gu,' ')+' ').includes(' '+name.toLowerCase()+' '));
  const day=q.match(/\b(today|yesterday)\b/);
  const metric=/\b(?:how many|count|number of|average|avg|mean)\b/.test(q);
  const passive=/\b(?:how|what|did|show|list|total|my|check|average|count|spent|spend|expenses?|purchases?|transactions?)\b/.test(q);
  if ((day || metric) && passive && !/\b(?:budget|limit|salary|income|add|record|log|afford|bill|save|earn|can i|per day|daily|forecast|weekly|year|week|largest|biggest)\b/.test(q)
      && !/\b(?:spent|paid) (?:rs\.? ?|₹|\$)?\d/.test(q) && matches.length<=1
      && /\b(?:spend\w*|spent|expenses?|purchases?|transactions?|paid|what about|how about)\b/.test(q)) {
    const focus=matches[0] || (/^(?:what|how) about\b/.test(q)?context.focus:null);
    return {stats:{day:day?.[1],focus}};
  }
  if (matches.length || /\b(?:week\w*|year\w*|today|yesterday|compare|versus|vs|more|less|budget|limit|afford|target|forecast)\b/.test(q)) return null;
  if (/\b(?:bills? (?:are )?(?:coming|due|left|pending)|upcoming bills?|pending bills?|what do i owe|recurring (?:payments|charges))\b/.test(q))
    return insight('bills');
  if (/\b(?:savings? rate|what (?:percentage|percent).*sav|how much (?:have i|did i|am i) sav)\w*/.test(q) && !/\d/.test(q))
    return insight('rate');
  if (/\b(?:negative|deficit|shortfall|overdrawn|overspen[dt]\w*|why.*balance)\b/.test(q)) return insight('explain');
  if (context.goal!=null && /how much.*left|remaining/.test(q)) return null;
  if (/\b(?:balance|cash flow|money (?:is )?left|net income|how much (?:money )?do i have)\b/.test(q) && !/\d/.test(q)) return insight('balance');
  if (/\b(?:salary|earned|income|earnings)\b/.test(q) && !/\d|save|spen|expense|summary|add|record|change|delete|wrong|missing/.test(q)) return insight('income');
  if (/^(?:show (?:me )?(?:my )?|what (?:is|was) (?:my )?|how much (?:did i spend|have i spent|do i spend)|my )?(?:total )?(?:spending|expenses|expenditure|expenses total)?(?: (?:this|last|previous) month)?$/.test(q) && /spend|spent|expenses|expenditure/.test(q)) return insight('spend');
  return null;
}

// Accept only complete terms. No loan data is written to the ledger.
function loanEstimate(q,previous) {
  let {principal,rate,months}=previous||{};
  if (previous) {
    const n=Number(q.match(/\d+(?:\.\d+)?/)[0]);
    if (/%|percent/.test(q)) rate=n;
    else months=n*(q.includes('year')?12:1);
  } else {
    const parts=q.match(/^(?:calculate |estimate |what is (?:the )?)?(?:emi|loan|borrow)(?: for| of| on)?\s+(?:₹|\$|rs\.?\s*|inr\s*|usd\s*)?(\d{1,10}|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?\s+(?:at\s+)?(\d{1,3}(?:\.\d{1,3})?)\s*(?:%|percent)(?: annual)?\s+(?:for\s+)?(\d{1,3})\s*(months?|years?)$/);
    if (!parts) return null;
    principal=Number(parts[1].replaceAll(',','')+'.'+(parts[2]||'0'));
    rate=Number(parts[3]);
    months=Number(parts[4])*(parts[5].startsWith('year')?12:1);
  }
  if (!(principal>0 && principal<1e10 && rate>=0 && rate<=100 && months>=1 && months<=480 && Number.isInteger(months))) return null;
  const r=rate/1200;
  const payment=r===0 ? principal/months : principal*r/(-Math.expm1(-months*Math.log1p(r)));
  return {principal,rate,months,payment,interest:Math.max(0,payment*months-principal)};
}

function explainMoney(topic,a,cash) {
  const asCents=n=>Math.round(n*100);
  const earned=asCents(a.income), spent=asCents(a.spent), pending=asCents(a.pending);
  const net=earned-spent;
  const balance=!earned ? 'No income is recorded. Add income in Monthly plan to see how much is available.' :
    net<0?'Recorded expenses exceed income by '+cash(-net/100)+'.':
    'Recorded income minus expenses leaves '+cash(net/100)+'.';
  const bills=pending?' Upcoming recurring bills total '+cash(pending/100)+'.':'';
  const lead=a.categories[0];
  const detail=lead?' Your biggest category is '+lead.label+' at '+cash(lead.amount)+'.':'';
  const result=(title,text,next,go)=>({title,text,next,go});
  switch(topic) {
    case 'borrow':
      return result('Thinking about borrowing?','I can’t lend money or approve a loan. '+balance+bills+
        ' I can estimate a monthly repayment if you give me the amount, annual rate and term.',
        ['Estimate an EMI','How can I save more?','Upcoming bills']);
    case 'rate':
      return result('Savings rate', !earned?'A savings rate needs recorded income. Add your income in Monthly plan first.':
        'You '+(net>=0?'kept ':'spent beyond your income by ')+cash(Math.abs(net)/100)+'. Your savings rate is '+(100*net/earned).toFixed(1)+'% of recorded income.'+bills,
        ['How can I save more?','Show my balance'],'plan');
    case 'income':
      return result('Monthly income', earned?'You recorded '+cash(a.income)+' in income this month.':'No income has been entered for this month. Add a salary or other income in Monthly plan.',
        ['My savings rate','Show my balance'],'plan');
    case 'spend':
      return result('Total spending','You recorded '+cash(a.spent)+' in expenses.'+detail,
        ['Show all categories','How many purchases?','Compare months']);
    case 'bills':
      return result('Upcoming bills',pending?'Active recurring expenses still due total '+cash(a.pending)+'. These are separate from payments already recorded.':'No upcoming recurring bills are recorded for this month. Check Monthly plan for the next scheduled dates.',
        ['Show my budget','Show my balance'],'plan');
    case 'balance':
      return result('Monthly balance',cash(a.income)+' income minus '+cash(a.spent)+' spent leaves '+cash(net/100)+'. '+
        (!earned?'Add income in Monthly plan for a more complete picture.':'This only reflects entries in Tally.')+bills,
        ['Why is that?','My savings rate','Upcoming bills']);
    case 'explain':
      return result(net<0?'Why the balance is negative':'How your balance works',
        'Your monthly balance is recorded income ('+cash(a.income)+') minus expenses ('+cash(a.spent)+'). '+
        (net<0?'That puts it '+cash(-net/100)+' below zero. ':'It is '+cash(net/100)+'. ')+
        (!earned?'Check for missing income in Monthly plan. ':'')+'This figure does not show your bank balance.'+detail,
        ['Show my largest purchases','How do I add income?','How can I save more?']);
  }
}

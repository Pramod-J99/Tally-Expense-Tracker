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
  if (compare && !named.length && follow && /why|that|it|went up/.test(q)) return {command:'Compare'};
  if (rows && !named.length && !compare) return {command:'Largest purchases'};
  if (/^(and |what about |how about )?(last|previous|this) month[ ?.]*$/.test(q)) return {command:context.command||'Monthly summary'};
  return {};
}

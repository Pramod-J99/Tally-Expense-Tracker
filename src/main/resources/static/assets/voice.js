'use strict';

// Recognizers may return "thirty thousand" or "30,000" for the same phrase.
function voiceQuestion(text) {
  const values = {zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,
    ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,
    eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
  const scale = {hundred:100,thousand:1000,lakh:100000};
  const word = '(?:'+Object.keys({...values,...scale}).join('|')+')';
  const phrase = new RegExp('\\b'+word+'(?:[ -](?:and )?'+word+')*\\b','gi');
  return text.trim().replace(/\bO[ .-]*T[ .-]*P\b/gi,'OTP').replace(phrase,part=>{
    const words = part.toLowerCase().split(/[ -]+/).filter(w=>w!=='and');
    let sum = 0, group = 0, prior = null;
    for (const w of words) {
      if (w in scale) {
        if (!group) return part;
        if (w==='hundred') group*=100;
        else { sum+=group*scale[w]; group=0; }
        prior = null;
      } else {
        const n = values[w];
        if (prior!=null && !(prior>=20 && prior%10===0 && n<10)) return part;
        group+=n;
        prior = n;
      }
    }
    return String(sum+group);
  }).replace(/(\d)\s+(?:rupees?|dollars?)\b/gi,'$1').replace(/(\d+(?:\.\d+)?)\s+(thousand|lakh|hundred)\b/gi,
    (_,number,unit)=>String(Math.round(Number(number)*scale[unit.toLowerCase()]*100)/100));
}

// Speak answer content only. Skip the user's transcript, UI controls and old turns.
function spokenAnswer({section,data:a,period,coach}) {
  if (a && !coach) {
    const money = value=>{
      const amount = Math.round(Math.abs(value)*100);
      const unit = a.currency==='INR'?'rupee':'dollar';
      return Math.floor(amount/100)+' '+unit+(Math.floor(amount/100)===1?'':'s')+
        (amount%100?' and '+amount%100+(a.currency==='INR'?' paise':' cents'):'');
    };
    const f = a.focus;
    if (a.tools.includes('LARGEST') && a.largest.length) {
      return 'Your largest '+(f?f.name+' ':'')+'purchases in '+period+' include '+
        a.largest.slice(0,3).map(x=>x.label.split(' / ')[0].slice(0,55)+' for '+money(x.amount)).join(', ')+'.';
    }
    if (f && !a.tools.includes('LARGEST')) {
      let answer = 'In '+period+', you spent '+money(f.spent)+' on '+f.name+' across '+f.count+' purchase'+(f.count===1?'':'s')+'.';
      if (a.tools.includes('COMPARE')) {
        const delta = f.spent-f.previous;
        answer += delta===0?' The previous month was the same.':' That’s '+money(delta)+(delta>0?' more':' less')+' than the previous month, when you made '+f.priorCount+' purchase'+(f.priorCount===1?'':'s')+'.';
        if (f.count && f.priorCount) answer += ' Your average purchase went from '+money(f.previous/f.priorCount)+' to '+money(f.spent/f.count)+'.';
      }
      return answer;
    }
    if (a.tools[0]==='SUMMARY' && (a.spent || a.income)) {
      const net = Math.round(a.income*100)-Math.round(a.spent*100);
      let answer = 'In '+period+', you spent '+money(a.spent)+'. ';
      if (a.income) answer += 'You recorded '+money(a.income)+' in income. '+
        (net<0?'Expenses exceeded income by '+money(net/100):'That leaves '+money(net/100))+'. ';
      if (a.pending) answer += 'Upcoming bills total '+money(a.pending)+'. ';
      if (a.categories.length) answer += a.categories[0].label+' is your largest category. Try asking for a breakdown.';
      return answer;
    }
    if (a.tools[0]==='PLAN') {
      const p = a.plan;
      if (p.target!=null && !p.income) return 'What monthly income should I use for this estimate?';
      if (p.proposed!=null && p.proposed<=0) return 'That savings target leaves no room for expenses. Try a lower target.';
      if (p.available==null) return 'There is no saved limit for '+period+'. How much would you like to save this month?';
      const intro = p.purchase!=null?'For a purchase of '+money(p.purchase)+', ':
        p.target!=null?'To save '+money(p.target)+', your proposed spending limit is '+money(p.proposed)+'. ':
        'Your limit is '+money(a.budget)+'. ';
      const lead = intro+(p.purchase!=null?'you':'You');
      if (p.available<0) return lead+' would be over your limit by '+money(p.available)+' after bills.';
      return lead+' would have '+money(p.available)+' left after bills.'+
        (p.days?' That’s '+money(p.daily)+' per day for the rest of the month.':'');
    }
    if (a.tools[0]==='DUPLICATES') return a.duplicates.length ?
      'I found '+a.duplicates.length+' possible duplicate groups. Review them in Ask Tally. I haven’t removed anything.' :
      'I found no repeated expenses with the same date, title and amount in '+period+'.';
  }
  const lines = [];
  for (const node of section.querySelectorAll('h3,p,.ask-row')) {
    const line = node.classList.contains('ask-row') ?
      [...node.children].map(child=>child.textContent).join(', ') : node.textContent;
    if (lines.length>=11 || lines.join(' ').length+line.length>680) {
      lines.push('The full breakdown is in Ask Tally.');
      break;
    }
    lines.push(line.trim().replace(/[.?!]?$/,end=>end||'.'));
  }
  if (!lines.length) lines.push('Try asking about your spending, a savings goal or a problem with Tally.');
  return lines.join(' ').replace(/[₹$][\d,]+(?:\.\d{2})?/g,value=>{
    const [units,fraction] = value.slice(1).replaceAll(',','').split('.');
    const rupees = value[0]==='₹';
    const currency = rupees?'rupee':'dollar';
    return units+' '+currency+(units==='1'?'':'s')+
      (Number(fraction)?' and '+Number(fraction)+(rupees?' paise':' cents'):'');
  }).replaceAll(' · ', ', ').replaceAll('OTP','O T P');
}

function initTallyVoice(submit,discard=()=>{},engine=()=>"smart") {
  const dialog = $('voiceDialog'), start = $('voiceStart'), end = $('voiceEnd');
  const heard = $('voiceHeard'), reply = $('voiceReply'), auto = $('voiceAuto');
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  const cloud = $('voiceCloud');
  const language = $('voiceLang');
  const lang = ()=>language.value || 'en-IN';
  let generation = 0, recognition, speech, timer, turns = 0;
  const active = id=>id===generation && dialog.open && !document.hidden;
  function halt() {
    generation++;
    clearTimeout(timer);
    if (recognition) {
      const old = recognition;
      recognition = null;
      try { old.abort(); } catch { /* Already ended. */ }
    }
    if (speech) {
      speech = null;
      synth.cancel();
    }
  }
  function state(mode,label,button) {
    dialog.dataset.mode = mode;
    cloud.disabled = mode==='thinking';
    language.disabled=mode!=='idle';
    $('voiceInterrupt').hidden=mode!=='speaking';
    $('voiceState').textContent = label;
    start.textContent = button || 'Start talking';
    start.hidden = mode==='unsupported';
    start.disabled = mode==='thinking';
    end.textContent = mode==='idle'||mode==='unsupported'?'Close':'End voice';
  }
  function idle(label,message) {
    halt();
    cloud.checked = false;
    state('idle',label,'Start talking');
    if (message) reply.textContent = message;
  }
  function close() {
    discard();
    halt();
    dialog.close();
    heard.textContent = reply.textContent = '';
  }
  function speak(id,answer) {
    if (!active(id)) return;
    reply.textContent = answer;
    reply.scrollTop = 0;
    state('speaking','Tally is speaking','Stop speaking');
    // Short utterances avoid the long-phrase cutoff in some browser voices.
    const chunks = answer.match(/.{1,145}(?:\s|$)|\S+/g) || [answer];
    function next() {
      if (!active(id)) return;
      clearTimeout(timer);
      if (!chunks.length) {
        speech = null;
        if (!auto.checked || turns>=10) return idle('Ready for another question');
        state('gap','Ready for your follow-up','Pause');
        timer = setTimeout(()=>{if (active(id) && auto.checked) listen();},550);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks.shift());
      speech = utterance;
      const outputLang=/[\u0c00-\u0c7f]/.test(answer)?'te-IN':/[\u0900-\u097f]/.test(answer)?'hi-IN':'en-IN';
      utterance.lang = outputLang;
      const voices = synth.getVoices?.() || [];
      const voice = voices.find(v=>v.localService && v.lang===outputLang) ||
        voices.find(v=>v.localService && v.lang.startsWith(outputLang.slice(0,2)));
      if (voice) utterance.voice = voice;
      utterance.onend = ()=>{if (speech===utterance) next();};
      const failed = ()=>{if (active(id) && speech===utterance) idle('Audio unavailable. Read the answer below.');};
      utterance.onerror = failed;
      timer = setTimeout(failed,30000);
      try { synth.speak(utterance); } catch { failed(); }
    }
    next();
  }
  async function respond(id,transcript) {
    if (!active(id)) return;
    if (!transcript) return idle('I didn’t catch that','Start again and speak after the microphone is ready.');
    if (/^(?:stop|stop listening|end voice|goodbye|exit|ఆపు|रुको|बंद करो)[.!?]*$/i.test(transcript)) return close();
    if (transcript.length>320) return idle('Try a shorter question','Please use 320 characters or fewer.');
    const currency = $('currency').textContent;
    if ((currency==='INR' && /\$|\busd\b|\bdollars?\b/i.test(transcript)) ||
        (currency==='USD' && /₹|\binr\b|\brupees?\b|रुप|రూపా/i.test(transcript))) {
      discard();
      return idle('Check the currency','Please use your profile currency, '+currency+'. No currency conversion is available.');
    }
    const question = voiceQuestion(transcript);
    state('thinking','Checking your question…','Please wait');
    reply.textContent = '';
    // The normal submit path screens sensitive input and attaches only the authenticated user.
    const optIn = cloud.checked && !$('voiceConsent').hidden;
    cloud.checked = false;
    const request = submit(question,optIn,lang());
    if (!request) return idle('Try another question','Keep passwords, codes and contact details private.');
    heard.hidden = false;
    heard.textContent = '“'+question+'”';
    const result = await request;
    if (!active(id)) return;
    if (!result) return idle('I couldn’t get an answer','Check your connection and try again.');
    turns++;
    speak(id,result.spoken||result.data?.guidance||spokenAnswer(result));
  }
  function listen() {
    halt();
    const id = generation;
    let transcript = '';
    state('starting','Opening microphone…','Pause');
    heard.hidden = true;
    heard.textContent = '';
    reply.textContent = lang()==='te-IN'?'“ఈ నెల ఎంత ఖర్చు చేశాను?” అని అడగండి.':
      lang()==='hi-IN'?'पूछें “इस महीने कितना खर्च किया?”':
      turns?'Ask a follow-up or say “stop”.':'Try “I spent 250 on lunch and 100 on petrol.”';
    try {
      const mic = new Recognition();
      recognition = mic;
      mic.lang = lang();
      mic.continuous = false;
      mic.interimResults = false;
      mic.maxAlternatives = 1;
      mic.onstart = ()=>{
        if (!active(id)) return;
        state('listening','Listening…','Pause');
        clearTimeout(timer);
        timer = setTimeout(()=>{if (active(id)) idle('Microphone paused','Start again when you’re ready.');},20000);
      };
      mic.onresult = event=>{
        if (!active(id) || recognition!==mic) return;
        const result = event.results[event.resultIndex];
        if (!result?.isFinal || transcript) return;
        transcript = result[0].transcript.trim();
        try { mic.stop(); } catch { /* The browser already stopped. */ }
      };
      mic.onerror = event=>{
        if (!active(id) || recognition!==mic) return;
        const messages = {
          'not-allowed':'Allow microphone access in your browser’s site settings, then try again.',
          'service-not-allowed':'Speech recognition is blocked here. Try a supported browser or use the keyboard.',
          'audio-capture':'Check that a microphone is connected and available.',
          'no-speech':'I didn’t hear a question. Try speaking closer to your microphone.',
          'language-not-supported':'The selected language for speech recognition is unavailable in this browser.',
          'network':'Speech recognition is unavailable. Check your connection or use the keyboard.'
        };
        idle('Microphone paused',messages[event.error]||'I couldn’t hear you. Please try again.');
      };
      // Wait for the microphone to actually close before starting the speaker.
      mic.onend = ()=>{
        if (!active(id) || recognition!==mic) return;
        clearTimeout(timer);
        recognition = null;
        respond(id,transcript).catch(()=>{if (active(id)) idle('Voice paused','Please try again or use the keyboard.');});
      };
      timer = setTimeout(()=>{if (active(id)) idle('Microphone unavailable','Check your microphone permissions.');},30000);
      mic.start();
    } catch { idle('Microphone unavailable','Check microphone access and try again.'); }
  }
  $('voiceOpen').onclick = ()=>{
    if (!$('askMonth').reportValidity()) return;
    discard();
    $('askCloud').checked = false;
    turns = 0;
    heard.hidden = true;
    state('idle','Ask a question out loud','Start talking');
    reply.textContent = 'Ask about your spending, plan a purchase or get help with Tally.';
    const supported = window.isSecureContext && Recognition && synth && window.SpeechSynthesisUtterance;
    cloud.checked = false;
    const conversation=engine()==='cloud';
    $('voiceConsent').hidden = !supported || (!conversation && $('askConsent').hidden);
    $('voiceScope').textContent=conversation?
      'Share this next transcript, monthly totals and up to 3 AI exchanges with OpenAI':
      'Share my next transcript with OpenAI for guidance or tool selection';
    auto.parentElement.hidden = !supported;
    if (!supported) {
      state('unsupported','Voice is unavailable here');
      reply.textContent = 'Try Chrome over HTTPS or localhost. You can still type questions in Ask Tally.';
    }
    dialog.showModal();
  };
  $('voiceInterrupt').onclick=()=>{
    if (dialog.dataset.mode!=='speaking') return;
    halt();
    const id=generation;
    state('gap','Getting ready…','Pause');
    timer=setTimeout(()=>{if(active(id)) listen();},250);
  };
  language.onchange=discard;
  start.onclick = ()=>{
    if (dialog.dataset.mode==='idle') { turns=0; listen(); }
    else idle('Voice paused','Start talking again when you’re ready.');
  };
  auto.onchange = ()=>{if (!auto.checked && dialog.dataset.mode==='gap') idle('Ready for another question');};
  end.onclick = close;
  dialog.oncancel = e=>{e.preventDefault();close();};
  dialog.onclose = ()=>{if (!dialog.open) halt();};
  document.addEventListener('visibilitychange',()=>{if (document.hidden && dialog.open) close();});
  window.addEventListener('pagehide',()=>{if (dialog.open) close();});
}

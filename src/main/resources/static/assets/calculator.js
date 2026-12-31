'use strict';

// Work with integer fractions so 10 / 3 * 3 stays 10. Round only the final result.
function calculateCents(expression) {
  if (expression.length > 80 || !/^-?\d+(?:\.\d*)?%?(?:[+*/-]\d+(?:\.\d*)?%?)*$/.test(expression))
    throw Error('Finish the calculation');
  const negative=expression.startsWith('-');
  const tokens = expression.replace(/^-/,'').match(/\d+(?:\.\d*)?%?|[+*/-]/g);
  function reduced(n,d) {
    let a=n<0n?-n:n, b=d;
    while (b) [a,b]=[b,a%b];
    return [n/a,d/a];
  }
  const add = ([a,b],[c,d]) => reduced(a*d+c*b,b*d);
  const mul = ([a,b],[c,d]) => reduced(a*c,b*d);
  let sum=[0n,1n], term=[0n,1n];
  for (let i=0;i<tokens.length;i+=2) {
    const op=tokens[i-1] || (negative?'-':'+');
    const percent=tokens[i].endsWith('%');
    const [whole,part='']=tokens[i].replace('%','').split('.');
    let value=[BigInt(whole+part),10n**BigInt(part.length)*(percent?100n:1n)];
    if (op==='*') term=mul(term,value);
    else if (op==='/') {
      if (!value[0]) throw Error('Cannot divide by zero');
      term=mul(term,[value[1],value[0]]);
    } else {
      sum=add(sum,term);
      if (percent && i) value=mul(sum,value);
      term=op==='-' ? [-value[0],value[1]] : value;
    }
  }
  const [n,d]=add(sum,term);
  const cents=((n<0n?-n:n)*200n+d)/(2n*d);
  if (cents>999999999999n) throw Error('Amount too large');
  return Number(n<0n?-cents:cents);
}

function initCalculator(openEditor) {
  const dialog=$('calculator'), display=$('calcResult'), use=$('useAmount');
  const signs={'/':'÷','*':'×','-':'−','Backspace':'⌫','Clear':'AC'};
  const labels={'/':'Divide','*':'Multiply','-':'Subtract','+':'Add','%':'Percent','=':'Equals'};
  let expr='', done=false, cents=null;
  function draw() {
    const line=$('calcExpression');
    line.textContent=expr.replace(/[+*/-]/g,key=>' '+(signs[key]||key)+' ') || 'Enter an amount';
    line.scrollLeft=line.scrollWidth;
    cents=null;
    try {
      cents=calculateCents(expr || '0');
      display.textContent=money(cents/100);
    } catch (error) {
      display.textContent=error.message;
    }
    use.disabled=!(cents>0) || $('add').disabled;
  }
  function press(key) {
    if (key==='Clear') expr='';
    else if (key==='Backspace') expr=expr.slice(0,-1);
    else if (key==='=') {
      if (cents!=null) {
        done=true;
        $('calcExpression').textContent=$('calcExpression').textContent.replace(/ =$/,'')+' =';
      }
      return;
    } else if (/^[+*/-]$/.test(key)) {
      if (!expr || expr==='-') return;
      if (done && cents!=null) expr=(cents/100).toFixed(2);
      expr=expr.replace(/[+*/-]$/,'')+key;
    } else if (key==='%') {
      if (!/\d$/.test(expr)) return;
      expr+='%';
    } else {
      if (done) expr='';
      const current=expr.split(/[+*/-]/).pop();
      if (current.endsWith('%') || (key==='.' && current.includes('.'))) return;
      if (key==='.' && !current) expr+='0';
      expr+=key;
    }
    done=false;
    draw();
  }
  for (const key of ['Clear','Backspace','%','/','7','8','9','*','4','5','6','-','1','2','3','+','0','.','=']) {
    const button=element('button',labels[key]?'calc-op':'',signs[key]||key);
    button.type='button';
    button.dataset.key=key;
    button.setAttribute('aria-label',labels[key]||key);
    button.onclick=()=>{ if (expr.length<80 || ['Clear','Backspace','='].includes(key)) press(key); };
    $('calcKeys').append(button);
  }
  dialog.addEventListener('keydown',event=>{
    if ($('basicPanel').hidden || event.altKey || event.metaKey || event.ctrlKey) return;
    const key=event.key==='Enter' && event.target.closest('#calcKeys') ? '=' : event.key;
    if (/^[0-9+*/.=%-]$/.test(key) || key==='Backspace' || key==='Delete') {
      event.preventDefault();
      const name=key==='Delete'?'Clear':key;
      $('calcKeys').querySelector('[data-key="'+name+'"]').click();
    }
  });
  const modes=Array.from($('calcModes').children);
  const panels=[$('basicPanel'),$('billPanel'),$('dailyPanel')];
  modes.forEach((button,index)=>{
    button.onclick=()=>{
      modes.forEach((item,i)=>item.setAttribute('aria-pressed',String(i===index)));
      panels.forEach((panel,i)=>panel.hidden=i!==index);
      panels[index].querySelector('input')?.focus();
    };
  });
  panels.slice(1).forEach((panel,i)=>{
    const fields=Array.from(panel.querySelectorAll('input'));
    panel.oninput=()=>{
      const values=fields.map(input=>input.value.trim());
      panel.querySelector('output').textContent=planAmount(i,...values,money);
    };
    panel.oninput();
  });
  function open() {
    modes[0].click();
    const editing=$('editor').open;
    const field=$('amount');
    expr=editing && field.validity.valid && /^\d+(\.\d+)?$/.test(field.value) ? field.value : '';
    done=!!expr;
    use.textContent=editing?'Use amount':'Use in new expense';
    draw();
    dialog.showModal();
    $('calcKeys').firstElementChild.focus();
  }
  $('openCalc').onclick=$('calculateAmount').onclick=open;
  use.onclick=()=>{
    if (!(cents>0) || $('add').disabled) return;
    dialog.close();
    if (!$('editor').open) openEditor();
    $('amount').value=(cents/100).toFixed(2);
    $('amount').dispatchEvent(new Event('input',{bubbles:true}));
    $('title').focus();
  };
}

// Use the calculator's integer units. No payment or ledger update occurs.
function planAmount(mode, first, second, third, format) {
  const valid=x=>/^\d{1,9}(?:\.\d{1,2})?$/.test(x);
  const count=(x,max)=>/^\d{1,3}$/.test(x) && Number(x)>0 && Number(x)<=max;
  const show=n=>format(n/100);
  if (!first) return mode ? 'Enter your budget and spending so far.' : 'Enter the bill to see each share.';
  if (!valid(first)) return 'Enter an amount with up to two decimal places.';
  const value=calculateCents(first);
  if (mode) {
    if (!valid(second) || !count(third,366)) return 'Enter spending and 1 to 366 days.';
    const left=value-calculateCents(second);
    return left<0 ? 'Over budget by '+show(-left) :
      show(Math.floor(left/Number(third)))+' per day · '+show(left)+' left';
  }
  const tip=third || '0';
  if (!value || !count(second,100) || !valid(tip) || Number(tip)>100)
    return 'Use a positive bill, 1 to 100 people and a tip from 0 to 100%.';
  const total=calculateCents(first+'+'+tip+'%');
  const n=Number(second), part=Math.floor(total/n), extra=total%n;
  const shares=extra ? extra+' × '+show(part+1)+' and '+(n-extra)+' × '+show(part) : show(part)+' each';
  return shares+' · Total '+show(total);
}

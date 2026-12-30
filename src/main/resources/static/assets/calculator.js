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
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const key=event.key==='Enter' && event.target.closest('#calcKeys') ? '=' : event.key;
    if (/^[0-9+*/.=%-]$/.test(key) || key==='Backspace' || key==='Delete') {
      event.preventDefault();
      const name=key==='Delete'?'Clear':key;
      $('calcKeys').querySelector('[data-key="'+name+'"]').click();
    }
  });
  function open() {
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

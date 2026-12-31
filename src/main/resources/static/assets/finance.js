'use strict';

function keyOf(item) {
  return item.customCategory ? ':' + item.customCategory : item.category;
}

function categoryFields(key) {
  return key.startsWith(':') ? {category:'OTHER',customCategory:key.slice(1)} : {category:key};
}

// One pass over daily totals. Redrawing a chart then needs at most 31 lookups.
function indexSpending(rows) {
  const totals=new Map();
  for (const {date,amount} of rows) {
    const cents=Math.round(amount*100);
    for (const key of [date,date.slice(0,7),date.slice(0,4)])
      totals.set(key,(totals.get(key)||0)+cents);
  }
  return totals;
}

function initFinance(refresh, notify) {
  let account, totals;
  const today = dateValue(new Date());
  const current = today.slice(0,7);
  $('month').value = $('chartMonth').value = current;
  const cents = n => Math.round(n*100);
  const sum = rows => rows.reduce((total,row) => total + cents(row.amount),0);
  const show = n => money(n/100);
  const monthName = month => new Date(month+'-01T12:00:00').toLocaleString('en-IN',{month:'long',year:'numeric'});
  const assistant = initAssistant(refresh,notify);
  const controls = document.querySelectorAll('#tabs button');
  let pendingTab, loadedAt = -Infinity;
  controls.forEach(button => button.onclick = () => {
    if (!account) {
      // Keep the latest choice while the initial account request is in flight.
      pendingTab = button;
      $('tabs').setAttribute('aria-busy','true');
      notify('Loading your account…');
      return;
    }
    if (button.getAttribute('aria-pressed') === 'true') {
      window.scrollTo({top:0,behavior:'instant'});
      return;
    }
    selectTab(button);
    if (button.dataset.screen !== 'assistant' && performance.now() - loadedAt >= 15000) refresh();
  });

  function selectTab(button) {
    window.scrollTo({top:0,behavior:'instant'});
    controls.forEach(item => {
      $(item.dataset.screen).hidden = item!==button;
      item.setAttribute('aria-pressed',String(item===button));
    });
    if (button.dataset.screen === "assistant") assistant.open();
  }

  function update(data) {
    account = data;
    loadedAt = performance.now();
    if ($('profile').disabled) {
      for (const id of ['profile','add','pdf','xlsx']) $(id).disabled = false;
    }
    totals = indexSpending(data.daily);
    const {currency,name,photo,labels} = data;
    formatMoney = new Intl.NumberFormat(currency==='INR'?'en-IN':'en-US',{style:'currency',currency});
    $('currency').textContent = currency;
    $('userName').textContent = name;
    $('avatar').textContent = name.split(/\s+/).slice(0,2).map(p=>p[0]).join('').toUpperCase();
    if (photo) {
      const image = element('img');
      image.src = photo;
      image.alt = '';
      $('avatar').replaceChildren(image);
    }
    for (const label of labels) {
      const key = ':'+label;
      if (categories[key]) continue;
      categories[key] = [label,'hsl('+ (Object.keys(categories).length*137%360)+' 52% 48%)'];
      for (const id of ['category','categoryFilter']) $(id).add(new Option(label,key));
    }
    renderPlan();
    drawChart();
    if (pendingTab) {
      const choice = pendingTab;
      pendingTab = null;
      $('tabs').removeAttribute('aria-busy');
      $('notice').hidden = true;
      selectTab(choice);
    }
  }

  function balances(month) {
    const spent = totals.get(month)||0;
    const limit = cents(account.budgets.find(b=>b.month===month)?.amount || 0);
    return {spent,limit};
  }

  function renderPlan() {
    if (!account) return;
    const month = $('month').value || current;
    const income = account.entries.filter(e=>!e.category && e.date.startsWith(month));
    const {spent,limit} = balances(month);
    const earned = sum(income);
    $('earnings').textContent = show(earned);
    $('outflow').textContent = show(spent);
    $('saved').textContent = show(earned-spent);
    $('saved').classList.toggle('loss',spent>earned);
    $('meter').value = limit ? Math.min(100,100*spent/limit) : 0;
    $('meter').classList.toggle('loss',limit && spent>limit);
    $('budgetStatus').textContent = !limit ? 'No limit for '+monthName(month)+'.' :
      show(spent)+' of '+show(limit)+' spent · '+show(Math.abs(limit-spent))+
      (spent>limit?' over budget':' left');
    $('budgetStatus').classList.toggle('loss',Boolean(limit && spent>limit));
    const now = balances(current);
    $('budgetWarning').hidden = !now.limit || now.spent<=now.limit;
    $('budgetWarning').textContent = monthName(current)+' · You are '+show(now.spent-now.limit)+' over your monthly budget.';
    entries('payments',income,false);
    entries('subscriptions',account.entries.filter(e=>e.category),true);
  }
  $('month').onchange = renderPlan;

  function entries(id,rows,repeat) {
    const box = $(id);
    box.replaceChildren();
    if (!rows.length) box.append(element('small','',repeat?'No monthly rules yet.':'No income recorded.'));
    for (const row of rows) {
      const line = element('div','entry');
      const name = element('div');
      name.append(element('strong','',row.title),element('small','',
        (repeat?categories[keyOf(row)][0]+' · Next ':'')+displayDate(row.date)));
      const remove = element('button','link-button',repeat?'Stop':'Delete');
      remove.onclick = async () => {
        if (!confirm(repeat?'Stop future charges for '+row.title+'? Previous expenses will stay.':'Delete income “'+row.title+'”?')) return;
        try {
          await api('finance/entries/'+row.id,'DELETE');
          await refresh();
        } catch (error) { notify(error.message); }
      };
      line.append(name,element('strong','',money(row.amount)),remove);
      box.append(line);
    }
  }

  function manage(title,fields,save,action='Save') {
    $('manageTitle').textContent = title;
    // Only fixed form templates go here. Account data is assigned through DOM properties.
    $('fields').innerHTML = fields;
    $('manageSave').textContent = action;
    showError('manageError','');
    $('manageForm').onsubmit = async event => {
      event.preventDefault();
      if ($('manageSave').disabled) return;
      const dialog = $('manage');
      dialog.oncancel = event => event.preventDefault();
      const buttons = dialog.querySelectorAll('button');
      buttons.forEach(button => button.disabled = true);
      try {
        const after = await save();
        if (after) {
          await refresh();
          after();
        } else refresh();
        dialog.close();
      } catch(error) { showError('manageError',error.message); }
      finally {
        buttons.forEach(button => button.disabled = false);
        dialog.oncancel = null;
      }
    };
    $('manage').showModal();
  }

  const amountField = '<label for="value">Amount</label><input type="number" id="value" class="form-control" min="0.01" max="9999999999.99" step="0.01" required>';
  $('setBudget').onclick = () => {
    const month = $('month').value || current;
    manage('Budget · '+monthName(month),amountField+'<small>Enter zero to remove this limit.</small>',
      async () => { await api('finance/budget','PUT',{month,amount:Number($('value').value)}); });
    $('value').min = '0';
    $('value').value = balances(month).limit/100 || '';
  };

  function addEntry(repeat) {
    const fields = '<label for="source">Title</label><input class="form-control" id="source" maxlength="120" required>'+
      amountField+'<label for="due">'+(repeat?'First charge':'Income date')+
      '</label><input type="date" id="due" class="form-control" required min="1900-01-01" max="9999-12-31">'+
      (repeat?'<label for="ruleCategory">Category</label><select id="ruleCategory" class="form-select"></select><p>Repeats monthly in India time. Past dates create all charges due through today.</p>':'');
    manage(repeat?'New monthly expense':'Record income',fields,async () => {
      const date = $('due').value;
      const entry = {title:$('source').value.trim(),date,amount:Number($('value').value)};
      if (repeat) Object.assign(entry,categoryFields($('ruleCategory').value));
      await api('finance/entries','POST',entry);
      if (!repeat) $('month').value = date.slice(0,7);
    });
    $('source').placeholder = repeat?'Rent or subscription':'Salary or freelance work';
    const month = $('month').value;
    $('due').value = repeat || !month || month===current ? today : month+'-01';
    if (repeat) for (const [key,[label]] of Object.entries(categories))
      $('ruleCategory').add(new Option(label,key));
  }
  $('income').onclick = () => addEntry(false);
  $('repeat').onclick = () => addEntry(true);

  $('newLabel').onclick = () => manage('New category',
    '<label for="labelName">Category name</label><input id="labelName" required maxlength="32" class="form-control">',
    async () => {
      const name = $('labelName').value.trim();
      await api('finance/labels','POST',{name});
      return () => $('category').value = ':'+name;
    });

  $('profile').onclick = () => {
    if (!account) return;
    let photo = account.photo;
    manage('Account settings',
      '<p id="address"></p><button type="button" class="link-button install-tally" data-install-tally hidden>Install Tally</button><label for="displayName">Full name</label><input id="displayName" maxlength="100" class="form-control" required>'+
      '<label for="picture">Profile photo</label><input id="picture" type="file" accept="image/png,image/jpeg,image/webp" class="form-control">'+
      '<button type="button" id="clearPicture" class="link-button">Remove photo</button>'+
      '<label for="unit">Currency</label><select id="unit" class="form-select"><option value="INR">₹ Indian rupee</option><option value="USD">$ US dollar</option></select>'+
      '<small>This changes the unit on all records. Amounts are not converted.</small>',
      async () => {
        const file = $('picture').files[0];
        if (file) {
          if (file.size>5000000 || !['image/jpeg','image/png','image/webp'].includes(file.type))
            throw new Error('Choose a JPEG, PNG or WebP photo under 5 MB.');
          const bitmap = await createImageBitmap(file);
          const canvas = element('canvas');
          canvas.width = canvas.height = 224;
          const side = Math.min(bitmap.width,bitmap.height);
          canvas.getContext('2d').drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,224,224);
          bitmap.close();
          photo = canvas.toDataURL('image/jpeg',0.85);
        }
        await api('finance/profile','PUT',{fullName:$('displayName').value.trim(),currency:$('unit').value,photo});
      });
    $('address').textContent = session.user.email;
    document.dispatchEvent(new Event('tally:install-controls'));
    $('unit').value = account.currency;
    $('displayName').value = account.name;
    $('clearPicture').onclick = () => {
      photo = null;
      $('picture').value = '';
      $('clearPicture').textContent = 'Photo removed on save';
    };
  };

  function drawChart() {
    if (!account) return;
    const month = $('chartMonth').value || current;
    const year = Number(month.slice(0,4));
    const mode = $('interval').value;
    const days = mode==='daily', months = mode==='monthly';
    const count = days ? new Date(year,Number(month.slice(5)),0).getDate() : months ? 12 : 5;
    const pad = n=>String(n).padStart(2,'0');
    const series = Array.from({length:count},(_,i)=>{
      const key = days ? month+'-'+pad(i+1) : months ? year+'-'+pad(i+1) : String(year-4+i);
      const label = days ? String(i+1) : months ? monthName(key).slice(0,3) : key;
      const name = days ? displayDate(key) : months ? monthName(key) : key;
      return {label,name,total:totals.get(key)||0};
    });
    const peak = series.reduce((a,b)=>a.total>=b.total?a:b);
    $('chartHeading').textContent = days ? monthName(month) : months ? 'Monthly spending · '+year : 'Yearly spending · '+(year-4)+'–'+year;
    $('insight').textContent = peak.total ? 'Peak · '+peak.name+' · '+show(peak.total) : 'No expenses recorded for this range.';
    $('chart').className = mode;
    $('chart').replaceChildren();
    $('chartReadout').textContent = 'Select a bar to compare it with the previous period.';
    series.forEach((point,i)=>{
      const button = element('button','bar');
      button.title = point.name+' · '+show(point.total);
      button.setAttribute('aria-label',button.title);
      const fill = element('span',point===peak && point.total?'peak':'');
      fill.style.height = Math.max(2,180*point.total/(peak.total||1))+'px';
      button.append(fill,element('small','',point.label));
      button.onclick = button.onfocus = () => {
        for (const other of $('chart').children) other.classList.toggle('chosen',other===button);
        const change = i ? point.total-series[i-1].total : 0;
        $('chartReadout').textContent = button.title+(i?' · '+(change===0?'Same as ':show(Math.abs(change))+(change>0?' more than ':' less than '))+series[i-1].name:'');
      };
      $('chart').append(button);
    });
    if (peak.total) $('chart').children[series.indexOf(peak)].click();
  }
  $('chartMonth').onchange = $('interval').onchange = drawChart;
  return {update,ready:()=>Boolean(account),invalidatePatterns:assistant.invalidatePatterns};
}

const libraries = new Map();
function loadExportLibrary(file) {
  if (!libraries.has(file)) libraries.set(file,new Promise((resolve,reject)=>{
    const script = element('script');
    script.src = '/assets/'+file+'.js';
    script.onload = resolve;
    script.onerror = () => {
      libraries.delete(file);
      reject(new Error('Unable to load export library.'));
    };
    document.head.append(script);
  }));
  return libraries.get(file);
}

async function exportExpenses(type,query,currency) {
  const data = [];
  let page = 0, pages;
  do {
    const result = await api('expenses?size=100&page='+page+'&'+query);
    data.push(...result.content);
    pages = result.totalPages;
  } while (++page<pages);
  if (!data.length) throw new Error('There are no matching expenses to export.');
  const headers = ['Date','Expense','Category','Note','Amount ('+currency+')'];
  const rows = data.map(x=>[x.expenseDate,x.title,x.customCategory || categories[x.category][0],x.description||'',x.amount]);
  const total = data.reduce((n,x)=>n+Math.round(x.amount*100),0)/100;
  rows.push(['','Total','','',total]);
  const name = 'Tally-'+dateValue(new Date())+'.'+type;
  if (type==='xlsx') {
    await loadExportLibrary('excel');
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Expenses',{views:[{state:'frozen',ySplit:1}]});
    sheet.addRow(headers);
    sheet.addRows(rows);
    [15,34,24,48,23].forEach((width,i)=>{
      sheet.getColumn(i+1).width = width;
      sheet.getColumn(i+1).alignment = {wrapText:true,vertical:'middle'};
    });
    sheet.getColumn(5).numFmt = '#,##0.00';
    sheet.getRow(1).font = {bold:true,color:{argb:'FFFFFFFF'}};
    sheet.getRow(1).fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FF126C52'}};
    sheet.lastRow.font = {bold:true};
    const link = element('a');
    link.href = URL.createObjectURL(new Blob([await workbook.xlsx.writeBuffer()],{
      type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    link.download = name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  } else {
    await loadExportLibrary('pdfmake.min');
    await loadExportLibrary('vfs_fonts');
    const body = [headers.map(text=>({text,bold:true,color:'white',fillColor:'#126c52'})),
      ...rows.map(row=>row.map((value,i)=> i===4 ? {text:value.toFixed(2),alignment:'right'} : value))];
    pdfMake.createPdf({defaultStyle:{fontSize:10},content:[
      {text:'Tally · Expense report',bold:true,fontSize:21,color:'#126c52'},
      {text:data.length+' expenses · '+currency+' '+total.toFixed(2),margin:[0,8,0,16]},
      {table:{headerRows:1,widths:[62,110,80,'*',85],body},layout:'lightHorizontalLines'}
    ]}).download(name);
  }
}

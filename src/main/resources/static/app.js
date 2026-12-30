'use strict';

const $ = id => document.getElementById(id);
const sessionKey = 'tally.session';
const categories = {
  FOOD:          ['Food',          '#2a9674'],
  TRANSPORT:     ['Transport',     '#6194ed'],
  SHOPPING:      ['Shopping',      '#eea349'],
  UTILITIES:     ['Utilities',     '#9776dc'],
  ENTERTAINMENT: ['Entertainment', '#eb7b8f'],
  HEALTHCARE:    ['Healthcare',    '#44b9c6'],
  OTHER:         ['Other',         '#84959b']
};
let formatMoney = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = amount => formatMoney.format(amount);
const dayFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const displayDate = value => dayFormat.format(new Date(value + 'T12:00:00'));
function dateValue(date) {
  // Calendar dates should never move by a day because of UTC conversion.
  const pad = number => String(number).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

function readSession() {
  try {
    const data = JSON.parse(localStorage.getItem(sessionKey));
    if (data?.token && data?.user?.fullName && Date.parse(data.expiresAt) > Date.now()) return data;
  } catch {
    // Missing, unavailable or corrupt storage is treated as signed out.
  }
  return null;
}

const session = readSession();
function signOut(expired = false) {
  if ($('dashboard')) $('dashboard').hidden = true;
  localStorage.removeItem(sessionKey);
  location.replace(expired ? '/?expired' : '/');
}

window.addEventListener('storage', event => {
  if (!event.key || event.key === sessionKey) location.reload();
});
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});

async function api(path, method = 'GET', body, signal) {
  const headers = { Accept: 'application/json' };
  if (body) headers['Content-Type'] = 'application/json';
  if (session) headers.Authorization = 'Bearer ' + session.token;
  let response;
  try {
    response = await fetch('/api/' + path, {
      method, headers, signal, body: body ? JSON.stringify(body) : undefined, cache: 'no-store'
    });
  } catch {
    throw new Error('Cannot reach Tally. Check your connection and try again.');
  }
  if (response.status === 401 && session) {
    signOut(true);
    throw new Error('Session expired.');
  }
  if (response.status === 204) return;
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const fields = Object.entries(result?.errors || {}).map(([field, message]) =>
      field.replace(/([A-Z])/g, ' $1').toLowerCase() + ' ' + message);
    const error = new Error(fields.join('. ') || result?.message || 'Request failed. Please try again.');
    error.status = response.status;
    throw error;
  }
  if (!result) throw new Error('Unexpected response. Please reload the page.');
  return result;
}

function showError(id, message) {
  $(id).textContent = message;
  $(id).hidden = !message;
}

function initAuth() {
  function resetStep(verify) {
    $('resetEmail').readOnly = verify;
    $('secondStep').hidden = $('otp').disabled = $('fresh').disabled = !verify;
    $('requestCode').textContent = verify ? 'Reset password' : 'Email code';
    showError('resetError','');
  }
  $('forgot').onclick = () => {
    $('resetForm').reset();
    $('resetEmail').value = $('email').value;
    resetStep(false);
    $('resetDialog').showModal();
  };
  $('resetDialog').oncancel = event => {
    if ($('requestCode').disabled) event.preventDefault();
  };
  $('cancelReset').onclick = () => $('resetDialog').close();
  $('resetForm').onsubmit = async event => {
    event.preventDefault();
    if ($('requestCode').disabled) return;
    $('cancelReset').disabled = $('requestCode').disabled = $('resetEmail').disabled = true;
    const email = $('resetEmail').value.trim();
    try {
      if ($('secondStep').hidden) {
        await api('auth/forgot-password', 'POST', {email});
        resetStep(true);
        $('otp').focus();
      } else {
        await api('auth/reset-password', 'POST', {email,code:$('otp').value,password:$('fresh').value});
        $('resetDialog').close();
        $('resetForm').reset();
        changeMode(false);
        $('email').value = email;
        $('authCaption').textContent = 'Password changed. Sign in with your new password.';
      }
    } catch (error) { showError('resetError',error.message); }
    finally { $('cancelReset').disabled = $('requestCode').disabled = $('resetEmail').disabled = false; }
  };
  let registering = false;
  const password = $('password');

  function reveal(visible) {
    password.type = visible ? 'text' : 'password';
    $('togglePassword').setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
    $('togglePassword').querySelector('use').setAttribute('href', '/assets/icons.svg#' + (visible ? 'hide' : 'eye'));
  }

  function changeMode(register) {
    registering = register;
    $('forgot').hidden = register;
    const action = register ? 'Create account' : 'Sign in';
    document.title = action + ' · Tally';
    $('loginTab').setAttribute('aria-pressed', String(!register));
    $('registerTab').setAttribute('aria-pressed', String(register));
    $('authHeading').textContent = register ? 'Create your account' : 'Welcome back';
    $('authCaption').textContent = register ? 'Start tracking your expenses with Tally.' : 'Sign in to your personal expense tracker.';
    $('authSubmit').querySelector('span').textContent = action;
    $('nameField').hidden = $('fullName').disabled = $('passwordHint').hidden = !register;
    $('fullName').required = register;
    password.autocomplete = register ? 'new-password' : 'current-password';
    password.minLength = register ? 8 : 1;
    password.value = '';
    reveal(false);
    showError('authError', '');
  }

  $('loginTab').onclick = () => changeMode(false);
  $('registerTab').onclick = () => changeMode(true);
  $('togglePassword').onclick = () => reveal(password.type === 'password');
  if (location.search.includes('expired')) showError('authError', 'Your session ended. Please sign in again.');

  function enterDashboard(result) {
    localStorage.setItem(sessionKey, JSON.stringify(result));
    location.replace('/dashboard.html');
  }

  const linking = $('linkGoogle');
  let pendingCredential;
  linking.onclose = () => {
    pendingCredential = undefined;
    $('linkForm').reset();
    showError('linkError', '');
  };
  linking.oncancel = event => { if ($('linkConfirm').disabled) event.preventDefault(); };
  $('linkCancel').onclick = () => linking.close();
  $('linkForm').onsubmit = event => {
    event.preventDefault();
    if (pendingCredential) googleLogin(pendingCredential, $('linkPassword').value);
  };

  async function googleLogin(credential, password) {
    if ($('authSubmit').disabled || $('resetDialog').open) return;
    const controls = ['authSubmit','loginTab','registerTab','forgot','linkConfirm','linkCancel'];
    controls.forEach(id => $(id).disabled = true);
    $('googleAccess').inert = true;
    showError(linking.open ? 'linkError' : 'authError', '');
    try {
      enterDashboard(await api('auth/google', 'POST', {credential, password}));
    } catch (error) {
      if (error.status === 409 && !linking.open) {
        pendingCredential = credential;
        $('linkHint').textContent = error.message;
        linking.showModal();
      } else if (linking.open) {
        $('linkPassword').value = '';
        showError('linkError', 'Link failed. Check your Tally password or cancel and try again.');
      } else showError('authError', error.message);
    } finally {
      controls.forEach(id => $(id).disabled = false);
      $('googleAccess').inert = false;
    }
  }

  async function initGoogle() {
    const {clientId, nonce} = await api('auth/google');
    if (!clientId || !nonce) return;
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => {
      const gis = window.google?.accounts?.id;
      if (!gis) return;
      gis.initialize({client_id:clientId, nonce, auto_select:false,
        callback:({credential}) => { if (credential && !linking.open) googleLogin(credential); }});
      const button = $('googleButton');
      let previousWidth;
      const draw = () => {
        const width = Math.min(400, Math.floor($('authForm').getBoundingClientRect().width));
        if (!width || width === previousWidth) return;
        previousWidth = width;
        button.replaceChildren();
        gis.renderButton(button, {type:'standard', text:'continue_with', size:'large',
          shape:'rectangular', theme:'outline', width});
        $('googleAccess').hidden = false;
      };
      draw();
      new ResizeObserver(draw).observe($('authForm'));
    };
    document.head.appendChild(script);
  }
  initGoogle().catch(() => { /* Email login works without Google. */ });

  $('authForm').onsubmit = async event => {
    event.preventDefault();
    const payload = { email: $('email').value.trim(), password: password.value };
    if (registering) payload.fullName = $('fullName').value.trim();
    showError('authError', '');
    if ($('authSubmit').disabled) return;
    $('authSubmit').setAttribute('aria-busy','true');
    const buttons = [$('authSubmit'), $('loginTab'), $('registerTab'), $('forgot')];
    buttons.forEach(button => button.disabled = true);
    try {
      const result = await api(registering ? 'auth/register' : 'auth/login', 'POST', payload);
      enterDashboard(result);
    } catch (error) {
      showError('authError', error.message);
      $('authSubmit').removeAttribute('aria-busy');
      buttons.forEach(button => button.disabled = false);
    }
  };
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '/assets/icons.svg#' + name);
  svg.append(use);
  return svg;
}

function initDashboard() {
  const pageSize = 8;
  let page = 0;
  let queryVersion = 0;
  let start = '';
  let end = '';
  let selected = null;
  let noticeTimeout;
  const filter = $('categoryFilter');
  const dateMenu = $('dateMenu');

  $('userName').textContent = session.user.fullName;
  $('avatar').textContent = session.user.fullName.split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  $('logout').onclick = () => signOut();
  $('dashboard').hidden = false;
  const checkExpiry = () => {
    const remaining = Date.parse(session.expiresAt) - Date.now();
    if (remaining <= 0) signOut(true);
    else setTimeout(checkExpiry, Math.min(remaining, 2147483647));
  };
  checkExpiry();
  for (const [key, [name]] of Object.entries(categories)) {
    filter.add(new Option(name, key));
    $('category').add(new Option(name, key));
  }

  function notify(message) {
    clearTimeout(noticeTimeout);
    $('notice').textContent = message;
    $('notice').hidden = false;
    noticeTimeout = setTimeout(() => $('notice').hidden = true, 3500);
  }

  const finance = initFinance(refresh,notify);
  function renderSummary(summary) {
    const top = summary.categories[0];
    $('highest').textContent = top ? 'Highest · ' + categories[keyOf(top)][0] + ' · ' +
      (100 * top.amount / summary.total).toFixed(1) + '%' : '';
    $('total').textContent = money(summary.total);
    $('total').classList.toggle('long', $('total').textContent.length > 11);
    $('count').textContent = summary.count + (summary.count === 1 ? ' expense' : ' expenses');
    const count = summary.categories.length;
    $('categoryCount').textContent = count;
    $('categoryLabel').textContent = count === 1 ? 'Category' : 'Categories';
    const legend = $('legend');
    legend.replaceChildren();
    legend.classList.toggle('compact', count > 4);
    const segments = [];
    let angle = 0;
    for (const group of summary.categories) {
      const category = keyOf(group), amount = group.amount;
      const [name, color] = categories[category];
      const degrees = 360 * amount / summary.total;
      const gap = count === 1 ? 0 : Math.min(2, degrees / 4);
      segments.push(color + ' ' + angle + 'deg ' + (angle + degrees - gap) + 'deg',
        '#fff ' + (angle + degrees - gap) + 'deg ' + (angle + degrees) + 'deg');
      angle += degrees;
      const item = element('button', 'legend-item');
      const dot = element('span', 'dot');
      dot.style.backgroundColor = color;
      item.title = (filter.value ? 'Clear category filter' : 'Filter by ' + name) +
        ' (' + (100 * amount / summary.total).toFixed(1) + '%)';
      item.append(dot, element('span', '', name), element('strong', '', money(amount)));
      item.onclick = () => {
        filter.value = filter.value === category ? '' : category;
        refresh(0,false);
      };
      legend.append(item);
    }
    $('donut').style.background = count ? 'conic-gradient(' + segments.join(',') + ')' : '#eaf0ed';
    if (!count) legend.append(element('span', 'muted', 'No spending to break down yet.'));
  }

  function actionButton(item, label, symbol, action) {
    const button = element('button', 'icon-btn ' + symbol);
    button.setAttribute('aria-label', label + ' ' + item.title);
    button.title = label;
    button.append(icon(symbol));
    button.onclick = () => action(item);
    return button;
  }

  function renderTable(result) {
    const fragment = document.createDocumentFragment();
    for (const item of result.content) {
      const [name, color] = categories[keyOf(item)];
      const row = element('tr');
      row.style.setProperty('--accent', color);
      const title = element('td', 'item');
      const symbol = element('span', 'symbol');
      symbol.append(icon(item.category));
      const label = element('div', 'item-label');
      label.append(element('strong', '', item.title));
      if (item.description) {
        const description = element('small', '', item.description);
        description.title = item.description;
        label.append(description);
      }
      title.append(symbol, label);
      const category = element('td', 'item-category');
      category.append(element('span', 'tag', name));
      const actions = element('td', 'actions');
      actions.append(actionButton(item, 'Edit', 'edit', openEditor),
        actionButton(item, 'Delete', 'trash', confirmRemoval));
      row.append(title, category, element('td', 'date', displayDate(item.expenseDate)),
        element('td', 'amount', money(item.amount)), actions);
      fragment.append(row);
    }
    $('rows').replaceChildren(fragment);
    $('empty').hidden = result.totalElements > 0;
    if (!result.totalElements) {
      const filtered = Boolean(filter.value || start || end || $('search').value);
      $('empty').querySelector('h3').textContent = filtered ? 'No matching expenses' : 'No expenses yet';
      $('empty').querySelector('p').textContent = filtered ?
        'Try a different date range or category.' : 'Add your first expense to see your spending here.';
      $('emptyAction').textContent = filtered ? 'Clear filters' : '+ Add expense';
      $('emptyAction').onclick = filtered ? clearFilters : () => openEditor();
    }
    $('pagination').hidden = result.totalElements === 0;
    const first = page * pageSize + 1;
    $('pageLabel').textContent = 'Showing ' + first + '–' + (first + result.content.length - 1) +
      ' of ' + result.totalElements;
    $('prev').disabled = page === 0;
    $('next').disabled = page + 1 >= result.totalPages;
  }

  function filters() {
    const query = new URLSearchParams();
    if (start) query.set('startDate', start);
    if (end) query.set('endDate', end);
    if (filter.value.startsWith(':')) query.set('label', filter.value.slice(1));
    else if (filter.value) query.set('category', filter.value);
    if ($('search').value.trim()) query.set('q',$('search').value.trim());
    return query;
  }

  function clearFilters() {
    clearTimeout(timer);
    filter.value = $('search').value = '';
    setPeriod('', '', 'All time');
  }
  $('clearFilters').onclick = clearFilters;
  function syncFilters() {
    const labels = [];
    if (start || end) labels.push($('rangeLabel').textContent);
    if (filter.value) labels.push(filter.selectedOptions[0].textContent);
    if ($('search').value.trim()) labels.push('“' + $('search').value.trim() + '”');
    $('filterText').textContent = labels.join(' · ');
    $('filtersActive').hidden = !labels.length;
  }

  let summaryCache, pendingRead, accountDirty=true, retryPage=0;
  async function refresh(targetPage = page, reload = true) {
    // Only cancel superseded display reads. Writes have independent lifetimes.
    pendingRead?.abort();
    pendingRead = new AbortController();
    const read = path=>api(path,'GET',undefined,pendingRead.signal);
    if (reload) {
      accountDirty=true;
      summaryCache=null;
      finance.invalidatePatterns();
    }
    retryPage = targetPage;
    syncFilters();
    const version = ++queryVersion;
    const query = filters();
    const cached = summaryCache?.key===query.toString() && performance.now()<summaryCache.until
      ? summaryCache.value : null;
    $('loadError').hidden = true;
    $('dashboard').classList.add('is-reading');
    $('rows').setAttribute('aria-busy', 'true');
    try {
      const [result, summary, account] = await Promise.all([
        read('expenses?page=' + targetPage + '&size=' + pageSize + '&' + query),
        cached || read('expenses/summary?' + query),
        accountDirty || !finance.ready() ? read('finance') : null
      ]);
      if (version !== queryVersion) return;
      if (targetPage > 0 && targetPage >= result.totalPages) return refresh(Math.max(0, result.totalPages - 1));
      if (account) {
        finance.update(account);
        accountDirty=false;
      }
      if (cached && cached.count!==result.totalElements ||
          !account && [...result.content,...summary.categories].some(item=>!categories[keyOf(item)]))
        return refresh(targetPage,true);
      if (!cached) summaryCache={key:query.toString(),value:summary,until:performance.now()+15000};
      page = targetPage;
      renderSummary(summary);
      renderTable(result);
    } catch (error) {
      if (version !== queryVersion) return;
      $('loadError').hidden = false;
      $('loadError').querySelector('span').textContent = error.message;
      $('count').textContent = 'Unable to refresh spending';
      $('total').textContent = '—';
      $('highest').textContent = '';
      $('categoryLabel').textContent = 'Categories';
      $('legend').replaceChildren();
      $('donut').style.background = '#eaf0ed';
      $('categoryCount').textContent = '—';
      $('rows').replaceChildren();
      $('pagination').hidden = $('empty').hidden = true;
    } finally {
      if (version === queryVersion) {
        $('rows').setAttribute('aria-busy', 'false');
        $('dashboard').classList.remove('is-reading');
      }
    }
  }

  function setPeriod(from, to, label) {
    start = from;
    end = to;
    $('rangeLabel').textContent = label;
    dateMenu.open = false;
    refresh(0,false);
  }

  dateMenu.ontoggle = () => {
    $('startDate').value = start;
    $('endDate').value = end;
    $('endDate').setCustomValidity('');
  };
  document.addEventListener('click', event => {
    if (!dateMenu.contains(event.target)) dateMenu.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') dateMenu.open = false;
  });
  document.querySelectorAll('[data-period]').forEach(button => {
    button.onclick = () => {
      const today = new Date();
      const y = today.getFullYear();
      const m = today.getMonth();
      const ranges = {
        all: ['', ''],
        month: [dateValue(new Date(y, m, 1)), dateValue(new Date(y, m + 1, 0))],
        last: [dateValue(new Date(y, m - 1, 1)), dateValue(new Date(y, m, 0))],
        year: [y + '-01-01', y + '-12-31']
      };
      setPeriod(...ranges[button.dataset.period], button.textContent);
    };
  });
  $('dateForm').oninput = () => $('endDate').setCustomValidity('');
  $('dateForm').onsubmit = event => {
    event.preventDefault();
    const from = $('startDate').value;
    const to = $('endDate').value;
    if (from && to && from > to) {
      $('endDate').setCustomValidity('End date must be on or after start date.');
      $('endDate').reportValidity();
      return;
    }
    const label = from && to ? from + ' – ' + to : from ? 'From ' + from : to ? 'Until ' + to : 'All time';
    setPeriod(from, to, label);
  };

  function openEditor(item = null) {
    selected = item;
    $('categoryTip').hidden = true;
    $('expenseForm').reset();
    $('receiptReview').hidden = true;
    $('editorTitle').textContent = item ? 'Edit expense' : 'Add expense';
    $('save').textContent = item ? 'Save changes' : 'Add expense';
    $('title').value = item?.title || '';
    $('amount').value = item?.amount ?? '';
    $('expenseDate').value = item?.expenseDate || dateValue(new Date());
    $('category').value = item ? keyOf(item) : filter.value;
    $('description').value = item?.description || '';
    showError('editError', '');
    $('editor').showModal();
  }

  function confirmRemoval(item) {
    selected = item;
    $('deleteTitle').textContent = item.title;
    showError('deleteError', '');
    $('confirmation').showModal();
  }

  async function mutate(dialog, errorId, method, payload, message) {
    if (dialog.dataset.saving) return;
    dialog.dataset.saving = 'true';
    showError(errorId, '');
    const controls = dialog.querySelectorAll('button');
    controls.forEach(button => button.disabled = true);
    dialog.oncancel = event => event.preventDefault();
    try {
      const result = await api('expenses' + (selected ? '/' + selected.id : ''), method, payload);
      dialog.close();
      const outside = result && ((filter.value && filter.value !== keyOf(result)) ||
        (start && result.expenseDate < start) || (end && result.expenseDate > end));
      notify(message + (outside ? ' Outside the current filters.' : ''));
      refresh(method === 'POST' ? 0 : page);
    } catch (error) {
      showError(errorId, error.message);
    } finally {
      delete dialog.dataset.saving;
      controls.forEach(button => button.disabled = false);
      dialog.oncancel = null;
    }
  }

  $('expenseForm').onsubmit = event => {
    event.preventDefault();
    const payload = {
      title: $('title').value.trim(),
      amount: Number($('amount').value),
      ...categoryFields($('category').value),
      expenseDate: $('expenseDate').value,
      description: $('description').value.trim() || null
    };
    mutate($('editor'), 'editError', selected ? 'PUT' : 'POST', payload,
      selected ? 'Expense updated.' : 'Expense added.');
  };
  $('confirmDelete').onclick = () => mutate($('confirmation'), 'deleteError', 'DELETE', null, 'Expense deleted.');
  document.querySelectorAll('[data-close]').forEach(button => {
    button.onclick = () => button.closest('dialog').close();
  });
  $('prev').onclick = () => refresh(page - 1,false);
  $('next').onclick = () => refresh(page + 1,false);
  $('retry').onclick = () => refresh(retryPage);
  $('add').onclick = () => openEditor();
  initCalculator(openEditor);
  filter.onchange = () => refresh(0,false);
  let timer;
  $('search').oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(() => refresh(0,false),220);
  };
  for (const id of ['pdf','xlsx']) {
    $(id).onclick = async () => {
      $(id).disabled = true;
      try { await exportExpenses(id, filters(), $('currency').textContent); }
      catch(error) { notify(error.message); }
      finally { $(id).disabled = false; }
    };
  }
  refresh();
}

function applyTheme(dark) {
  document.documentElement.dataset.bsTheme = dark ? 'dark' : 'light';
  $('theme').textContent = dark ? '☀' : '☾';
  $('theme').setAttribute('aria-pressed',String(dark));
}
applyTheme(document.documentElement.dataset.bsTheme === 'dark');
$('theme').onclick = () => {
  applyTheme(document.documentElement.dataset.bsTheme !== 'dark');
  try { localStorage.setItem('tally.theme',document.documentElement.dataset.bsTheme); } catch { /* This tab only. */ }
};

if ($('dashboard')) {
  if (session) initDashboard();
  else location.replace('/');
} else if (session) {
  location.replace('/dashboard.html');
} else {
  initAuth();
}

// Only handles document navigation. Never cache financial data or intercept API calls.
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/startup.js').catch(() => {});
}

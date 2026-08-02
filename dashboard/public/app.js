(() => {
  'use strict';

  // ---------------- Theme ----------------
  const root = document.documentElement;
  const iconSun = document.getElementById('iconSun');
  const iconMoon = document.getElementById('iconMoon');

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    const isLight = theme === 'light';
    iconSun.style.display = isLight ? 'none' : 'block';
    iconMoon.style.display = isLight ? 'block' : 'none';
    try { localStorage.setItem('tl-theme', theme); } catch {}
  }
  let savedTheme = 'dark';
  try { savedTheme = localStorage.getItem('tl-theme') || 'dark'; } catch {}
  applyTheme(savedTheme);

  document.getElementById('btnTheme').addEventListener('click', () => {
    const current = root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    applyTheme(current === 'light' ? 'dark' : 'light');
  });

  // ---------------- Elements ----------------
  const fFrom = document.getElementById('fFrom');
  const fTo = document.getElementById('fTo');
  const fSymbol = document.getElementById('fSymbol');
  const fMagic = document.getElementById('fMagic');
  const fAuto = document.getElementById('fAuto');
  const fInterval = document.getElementById('fInterval');
  const fSearch = document.getElementById('fSearch');
  const pulseDot = document.getElementById('pulseDot');
  const statusText = document.getElementById('statusText');
  const toastEl = document.getElementById('toast');

  function toLocalInputValue(d) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function daysAgo(n) { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(0, 0, 0, 0); return d; }

  fFrom.value = toLocalInputValue(startOfToday());
  fTo.value = toLocalInputValue(new Date());

  // ---------------- Buttons ----------------
  document.getElementById('btnToday').addEventListener('click', () => {
    fFrom.value = toLocalInputValue(startOfToday());
    fTo.value = toLocalInputValue(new Date());
    load();
  });
  document.getElementById('btnWeek').addEventListener('click', () => {
    fFrom.value = toLocalInputValue(daysAgo(7));
    fTo.value = toLocalInputValue(new Date());
    load();
  });
  document.getElementById('btnAll').addEventListener('click', () => {
    fFrom.value = toLocalInputValue(new Date(2000, 0, 1));
    fTo.value = toLocalInputValue(new Date());
    load();
  });
  document.getElementById('btnRefresh').addEventListener('click', load);
  [fFrom, fTo, fSymbol, fMagic].forEach((el) => el.addEventListener('change', load));
  fSearch.addEventListener('input', () => renderRows(lastDeals));

  document.getElementById('btnExport').addEventListener('click', () => {
    const q = qs();
    const a = document.createElement('a');
    a.href = '/api/export.csv?' + q;
    a.download = 'tradelog_export.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('Export started');
  });

  let autoTimer = null;
  function scheduleAuto() {
    if (autoTimer) clearInterval(autoTimer);
    if (fAuto.checked) {
      autoTimer = setInterval(load, parseInt(fInterval.value, 10));
    }
  }
  fAuto.addEventListener('change', scheduleAuto);
  fInterval.addEventListener('change', scheduleAuto);

  // ---------------- Toast ----------------
  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
  }

  // ---------------- Data loading ----------------
  function qs() {
    const p = new URLSearchParams();
    if (fFrom.value) p.set('from', Math.floor(new Date(fFrom.value).getTime() / 1000));
    if (fTo.value) p.set('to', Math.floor(new Date(fTo.value).getTime() / 1000));
    if (fSymbol.value) p.set('symbol', fSymbol.value.trim());
    if (fMagic.value) p.set('magic', fMagic.value.trim());
    return p.toString();
  }

  function money(v) {
    v = v || 0;
    return (Math.round(v * 100) / 100).toFixed(2);
  }
  function moneyClass(v) { return v > 0 ? 'pos' : v < 0 ? 'neg' : 'neu'; }

  let lastDeals = [];
  let lastDealCount = null;
  let sortKey = 'time';
  let sortAsc = false;

  async function load() {
    const q = qs();
    try {
      const [sumRes, dealsRes] = await Promise.all([
        fetch('/api/summary?' + q),
        fetch('/api/deals?' + q),
      ]);
      if (!sumRes.ok || !dealsRes.ok) throw new Error('bad response');
      const s = await sumRes.json();
      const dealsData = await dealsRes.json();

      if (lastDealCount !== null && dealsData.length > lastDealCount) {
        const n = dealsData.length - lastDealCount;
        showToast(`${n} new deal${n > 1 ? 's' : ''} synced`);
      }
      lastDealCount = dealsData.length;
      lastDeals = dealsData;

      renderCards(s);
      renderEquity(s.equityCurve || []);
      renderSymbols(s.bySymbol || []);
      renderRows(lastDeals);

      pulseDot.className = 'pulse live';
      statusText.textContent = 'live · last sync ' + new Date().toLocaleTimeString();
    } catch (e) {
      pulseDot.className = 'pulse err';
      statusText.textContent = 'server unreachable — retrying…';
    }
  }

  // ---------------- Cards ----------------
  function renderCards(s) {
    const cards = [
      ['Closed trades', s.closedTrades + ' (deals: ' + s.deals + ')', 'neu'],
      ['Win / Loss / BE', `${s.wins} / ${s.losses} / ${s.breakeven}`, 'neu'],
      ['Win rate', s.winRatePct.toFixed(1) + '%', s.winRatePct >= 50 ? 'pos' : 'neg'],
      ['Net profit', money(s.netProfit), moneyClass(s.netProfit)],
      ['Gross profit', money(s.grossProfit), 'pos'],
      ['Gross loss', money(s.grossLoss), 'neg'],
      ['Profit factor', s.profitFactor.toFixed(2), s.profitFactor >= 1 ? 'pos' : 'neg'],
      ['Avg win', money(s.avgWin), 'pos'],
      ['Avg loss', money(s.avgLoss), 'neg'],
      ['Largest win', money(s.largestWin), 'pos'],
      ['Largest loss', money(s.largestLoss), 'neg'],
      ['Expectancy', money(s.expectancy), moneyClass(s.expectancy)],
      ['Total volume', s.totalVolume.toFixed(2) + ' lots', 'neu'],
    ];
    document.getElementById('cards').innerHTML = cards
      .map(
        ([label, value, cls]) => `
      <div class="card"><div class="label">${label}</div><div class="value ${cls}">${value}</div></div>
    `
      )
      .join('');
  }

  // ---------------- Equity curve ----------------
  function renderEquity(points) {
    const svg = document.getElementById('equityChart');
    const W = 600, H = 200, PAD = 10;
    if (!points.length) {
      svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="equity-empty">No closed trades in this window yet</text>`;
      document.getElementById('equitySub').textContent = 'closed trades, cumulative net';
      return;
    }
    const values = points.map((p) => p.equity);
    const min = Math.min(0, ...values);
    const max = Math.max(0, ...values);
    const range = max - min || 1;
    const stepX = points.length > 1 ? (W - PAD * 2) / (points.length - 1) : 0;
    const toY = (v) => H - PAD - ((v - min) / range) * (H - PAD * 2);
    const toX = (i) => PAD + i * stepX;

    let d = `M ${toX(0)} ${toY(values[0])}`;
    for (let i = 1; i < values.length; i++) d += ` L ${toX(i)} ${toY(values[i])}`;
    let area = d + ` L ${toX(values.length - 1)} ${toY(0)} L ${toX(0)} ${toY(0)} Z`;
    const zeroY = toY(0);

    svg.innerHTML = `
      <defs>
        <linearGradient id="equityGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.5"/>
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line x1="0" y1="${zeroY}" x2="${W}" y2="${zeroY}" class="equity-zero"/>
      <path d="${area}" class="equity-area"/>
      <path d="${d}" class="equity-line"/>
    `;
    document.getElementById('equitySub').textContent =
      `${points.length} trades · ending ${money(values[values.length - 1])}`;
  }

  // ---------------- Symbol breakdown ----------------
  function renderSymbols(bySymbol) {
    const el = document.getElementById('symbolList');
    if (!bySymbol.length) {
      el.innerHTML = '<div class="empty-sub" style="padding:8px 0;">No closed trades yet</div>';
      return;
    }
    const maxAbs = Math.max(...bySymbol.map((s) => Math.abs(s.net)), 1);
    el.innerHTML = bySymbol
      .map((s) => {
        const pct = Math.min(100, (Math.abs(s.net) / maxAbs) * 100);
        const cls = s.net >= 0 ? 'pos-bar' : 'neg-bar';
        return `
        <div class="symbol-row">
          <div class="symbol-name" title="${s.symbol}">${s.symbol}</div>
          <div class="symbol-bar-track"><div class="symbol-bar ${cls}" style="width:${pct}%"></div></div>
          <div class="symbol-val ${moneyClass(s.net)}">${money(s.net)}</div>
        </div>`;
      })
      .join('');
  }

  // ---------------- Table ----------------
  document.querySelectorAll('#dealsTable th').forEach((th) => {
    th.addEventListener('click', () => {
      const key = th.dataset.key;
      if (sortKey === key) sortAsc = !sortAsc;
      else { sortKey = key; sortAsc = false; }
      document.querySelectorAll('#dealsTable th').forEach((h) => h.classList.remove('sorted', 'asc'));
      th.classList.add('sorted');
      if (sortAsc) th.classList.add('asc');
      renderRows(lastDeals);
    });
  });

  function renderRows(deals) {
    const term = fSearch.value.trim().toLowerCase();
    let rows = deals;
    if (term) {
      rows = rows.filter((d) =>
        [d.symbol, d.comment, d.reason, d.type, d.entry]
          .filter(Boolean)
          .some((f) => String(f).toLowerCase().includes(term))
      );
    }
    rows = rows.slice().sort((a, b) => {
      let av = a[sortKey], bv = b[sortKey];
      if (typeof av === 'string') { av = (av || '').toLowerCase(); bv = (bv || '').toLowerCase(); }
      else { av = av || 0; bv = bv || 0; }
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });

    const tbody = document.getElementById('rows');
    const emptyState = document.getElementById('emptyState');
    if (!rows.length) {
      tbody.innerHTML = '';
      emptyState.style.display = 'block';
      return;
    }
    emptyState.style.display = 'none';
    tbody.innerHTML = rows
      .map(
        (d) => `
      <tr>
        <td>${new Date(d.time * 1000).toLocaleString()}</td>
        <td>${d.symbol || ''}</td>
        <td><span class="tag ${d.type}">${d.type || ''}</span></td>
        <td>${d.entry || ''}</td>
        <td>${(d.volume || 0).toFixed(2)}</td>
        <td>${d.price ?? ''}</td>
        <td class="${moneyClass(d.profit)}">${money(d.profit)}</td>
        <td>${money(d.swap)}</td>
        <td>${money(d.commission)}</td>
        <td>${d.reason || ''}</td>
        <td>${d.comment || ''}</td>
      </tr>`
      )
      .join('');
  }

  // ---------------- Boot ----------------
  load();
  scheduleAuto();
})();

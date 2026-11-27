// 買い時ノート — data.json を読んで表示するだけのアプリ。
const KEY = 'kaidoki-v1';
let data = null;
let view = 'now';
const store = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };
store.bought = store.bought || {};

const yen = (n) => '¥' + Math.round(n).toLocaleString('ja-JP');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const link = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${text}</a>`;
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const day = (s) => { const d = new Date(s + 'T00:00:00'); return d; };
const md = (s) => { const d = day(s); return `${d.getMonth() + 1}/${d.getDate()}`; };

// 1個あたりで比べる商品（unit あり）は price/qty で比較する
const unitPrice = (it, o) => (it.unit && o.qty ? o.price / o.qty : o.price);
function best(it) {
  if (!it.offers?.length) return null;
  return it.offers.reduce((a, o) => (unitPrice(it, o) < unitPrice(it, a) ? o : a));
}
function status(it) {
  const b = best(it);
  if (!b || it.target == null) return { k: 'wait', label: '様子見', diff: null };
  const p = unitPrice(it, b);
  const diff = p - it.target;
  if (diff < 0) return { k: 'good', label: '買い時', diff };
  if (diff <= it.target * 0.06) return { k: 'near', label: 'あと少し', diff };
  return { k: 'wait', label: '様子見', diff };
}

function spark(h, target) {
  if (!h || h.length < 2) return '';
  const ps = h.map((x) => x.p).concat(target ?? []);
  const lo = Math.min(...ps), hi = Math.max(...ps), W = 120, H = 30, pad = 3;
  const y = (v) => (hi === lo ? H / 2 : H - pad - ((v - lo) / (hi - lo)) * (H - pad * 2));
  const x = (i) => pad + (i / (h.length - 1)) * (W - pad * 2);
  const d = h.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.p).toFixed(1)}`).join(' ');
  const t = target != null ? `<line x1="0" x2="${W}" y1="${y(target)}" y2="${y(target)}"/>` : '';
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="値段の推移">${t}<path d="${d}"/></svg>`;
}

function card(it) {
  const b = best(it), st = status(it), bought = !!store.bought[it.id];
  const unit = it.unit ? `／${it.unit}` : '';
  const bp = b ? unitPrice(it, b) : null;
  let gap = '';
  if (st.diff != null) gap = st.diff < 0 ? `<span class="gap good">目安より ${yen(-st.diff)} 安い</span>` : `<span class="gap ${st.k}">目安まで あと ${yen(st.diff)}</span>`;
  const offers = (it.offers || []).map((o) => `<li>${link(o.url, `<span class="shop">${esc(o.shop)}${o.note ? `<small>${esc(o.note)}</small>` : ''}</span><span class="p">${yen(o.price)}${it.unit && o.qty ? `（${yen(o.price / o.qty)}${unit}）` : ''}</span>`)}</li>`).join('');
  const meta = [];
  if (it.targetNote) meta.push(`買い時の目安：${esc(it.targetNote)}`);
  if (it.last) meta.push(`前回：${md(it.last.date)} ${yen(it.last.price)}（${esc(it.last.shop)}）`);
  if (it.next) meta.push(`次の買いどき：${esc(it.next)}`);
  if (it.note) meta.push(esc(it.note));
  (it.links || []).forEach((l) => meta.push(link(l.url, esc(l.label) + ' ›')));
  return `<article class="card${bought ? ' bought' : ''}" data-id="${esc(it.id)}">
    <div class="head"><div><div class="name">${esc(it.name)}</div>${it.spec ? `<div class="spec">${esc(it.spec)}</div>` : ''}</div><span class="badge ${st.k}">${st.label}</span></div>
    ${b ? `<div class="price"><b>${yen(bp)}</b>${it.unit ? `<span class="t">${unit}</span>` : ''}${it.target != null ? `<span class="t">目安 ${yen(it.target)}${unit}</span>` : ''}${gap}</div>` : ''}
    <ul class="offers">${offers}</ul>
    <div class="meta">${meta.map((m) => `<div>${m}</div>`).join('')}</div>
    <div class="row">${spark(it.history, it.target)}<button class="mark" data-mark="${esc(it.id)}">${bought ? '✓ 買った' : '買ったら押す'}</button></div>
  </article>`;
}

function groups(items) {
  const m = new Map();
  items.forEach((it) => { if (!m.has(it.group)) m.set(it.group, []); m.get(it.group).push(it); });
  return m;
}

function cmpTable(list) {
  const rows = list.map((it) => ({ it, b: best(it), st: status(it) })).sort((a, c) => (a.b?.price ?? 1e9) - (c.b?.price ?? 1e9));
  const min = rows[0]?.b?.price;
  return `<table class="cmp"><thead><tr><th>機種</th><th style="text-align:right">最安</th><th style="text-align:right">目安</th><th>状態</th></tr></thead><tbody>${rows.map(({ it, b, st }) => `<tr class="${b?.price === min ? 'best' : ''}"><td>${b ? link(b.url, esc(it.name)) : esc(it.name)}<div class="spec">${b ? esc(b.shop) : ''}</div></td><td class="n">${b ? yen(b.price) : '—'}</td><td class="n">${it.target != null ? yen(it.target) : '—'}</td><td><span class="badge ${st.k}">${st.label}</span></td></tr>`).join('')}</tbody></table>`;
}

function render() {
  const main = document.getElementById('main');
  const items = data.items;
  const now = items.filter((it) => !store.bought[it.id] && ['good', 'near'].includes(status(it).k));
  document.getElementById('cNow').textContent = now.length || '';
  let h = '';
  if (view === 'now') {
    const good = now.filter((it) => status(it).k === 'good'), near = now.filter((it) => status(it).k === 'near');
    const live = data.sales.filter((s) => day(s.start) <= today() && today() <= day(s.end));
    if (live.length) h += `<h2>開催中のセール</h2>` + live.map(saleRow).join('');
    h += `<h2>買い時（目安より安い）</h2>` + (good.length ? good.map(card).join('') : '<div class="empty">今は目安を下回っている商品はありません</div>');
    if (near.length) h += `<h2>あと少し</h2>` + near.map(card).join('');
  } else if (view === 'daily' || view === 'want') {
    for (const [g, list] of groups(items.filter((it) => it.cat === view))) {
      h += `<h2>${esc(g)}</h2>`;
      if (view === 'want' && list.length > 1) h += cmpTable(list);
      h += list.map(card).join('');
    }
  } else {
    const order = [...data.sales].sort((a, b) => day(a.end) - day(b.end));
    h += `<h2>セール日程</h2>` + order.map(saleRow).join('');
  }
  main.innerHTML = h;
}

function saleRow(s) {
  const t = today(), st = day(s.start), en = day(s.end);
  const left = Math.round((en - t) / 864e5);
  let cls = 'past', tag = '終了';
  if (t < st) { cls = 'soon'; tag = `${Math.round((st - t) / 864e5)}日後に開始`; }
  else if (t <= en) { cls = 'live'; tag = left === 0 ? '今日まで' : `あと${left}日`; }
  return `<div class="card sale ${cls}"><div class="when">${md(s.start)}〜${md(s.end)}</div><div>${link(s.url, esc(s.name))}${s.note ? `<div class="spec">${esc(s.note)}</div>` : ''}</div><span class="left">${tag}</span></div>`;
}

document.querySelector('.views').addEventListener('click', (e) => {
  const b = e.target.closest('.view'); if (!b) return;
  view = b.dataset.v;
  document.querySelectorAll('.view').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  render(); window.scrollTo({ top: 0 });
});
document.getElementById('main').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mark]'); if (!b) return;
  const id = b.dataset.mark;
  if (store.bought[id]) delete store.bought[id]; else store.bought[id] = new Date().toISOString().slice(0, 10);
  save(); render();
});

fetch('data.json', { cache: 'no-cache' }).then((r) => r.json()).then((d) => {
  data = d;
  document.getElementById('updated').textContent = `価格の更新日：${d.updated}`;
  render();
}).catch(() => { document.getElementById('main').innerHTML = '<div class="empty">データを読み込めませんでした</div>'; });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

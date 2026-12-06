/* 결혼 준비 앱 — 홈(준비율·예식 정보) · 체크리스트 · 예산. 데이터는 이 폰의 브라우저(localStorage)에만 저장된다.
   기본 항목은 plan-data.js, 화면 모양은 app.css(미니멀). */
(function () {
  const KEY = 'wedding-plan-v2', OLD = 'wedding-roadmap-v1', DAY = 864e5, GOAL = window.PLAN_GOAL_DAYS;
  const CATS = window.PLAN_CATS, BASE = window.PLAN_ITEMS, GROUPS = window.COST_GROUPS;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const WD = ['일', '월', '화', '수', '목', '금', '토'];

  /* ───────── 데이터 ───────── */
  const blank = () => ({
    ev: { hall: '', addr: '', phone: '', date: '', time: '', guests: '', meal: '', rental: '', vat: false, rentalPaid: false, mealPaid: false },
    budget: 0, done: {}, edit: {}, removed: [], custom: [], backedUp: 0, photos: {},   // photos: {사진id: {ref, ts}} — 사진 파일은 IndexedDB
    costs: window.COST_DEFAULTS.map((c, i) => ({ id: 'k' + i, g: c.g, label: c.label, amount: '', paid: false, memo: '' }))
  });
  function load() {
    const s = blank();
    try {
      const v = JSON.parse(localStorage.getItem(KEY));
      if (v && typeof v === 'object') { Object.assign(s, v); s.ev = Object.assign(blank().ev, v.ev); return s; }
      const o = JSON.parse(localStorage.getItem(OLD));                      // 이전 버전의 예식 날짜·예산만 이어 받는다
      if (o && /^\d{4}-\d{2}-\d{2}$/.test(o.date || '')) s.ev.date = o.date;
      if (o && +o.budget > 0) s.budget = +o.budget;
    } catch {}
    return s;
  }
  let S = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('저장 공간이 부족하거나 막혀 있어요'); } };

  /* ───────── 날짜 · 금액 ───────── */
  const today0 = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };
  const parse = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const diff = (a, b) => Math.round((a - b) / DAY);
  const md = d => `${d.getMonth() + 1}/${d.getDate()}`;
  const full = d => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}(${WD[d.getDay()]})`;
  const won = n => { n = Math.round(+n || 0); return Math.abs(n) >= 10000 ? (n / 10000).toFixed(n % 10000 ? 1 : 0) + '억원' : n.toLocaleString() + '만원'; };
  const wedding = () => parse(S.ev.date);

  /* ───────── 체크리스트 계산 ───────── */
  const items = () => BASE.filter(i => !S.removed.includes(i.id)).map(i => ({ ...i, ...(S.edit[i.id] || {}) }))
    .concat(S.custom.map(c => ({ ...c })));
  const cat = id => CATS.find(c => c.id === id) || CATS[0];
  const isDone = i => !!S.done[i.id];
  const counted = () => items().filter(i => cat(i.c).counted);
  const due = i => { const w = wedding(); return w && i.d != null && i.d !== '' ? addDays(w, -i.d) : null; };
  const late = i => { const d = due(i); return !!d && !isDone(i) && d < today0(); };
  function progress() {
    const L = counted(), done = L.filter(isDone).length;
    return { total: L.length, done, pct: L.length ? Math.round(done / L.length * 100) : 0, late: L.filter(late).length };
  }
  function goalText(p) {
    const w = wedding(); if (!w) return '예식 날짜를 입력하면 목표일과 속도를 알려 드려요.';
    const goal = addDays(w, -GOAL), left = diff(goal, today0()), rest = p.total - p.done, gd = full(goal);
    if (!rest) return `목표 달성! 예식 ${GOAL}일 전(${gd})까지 모든 준비를 마쳤어요.`;
    if (left < 0) return `목표일(${gd})이 ${-left}일 지났어요 · 남은 ${rest}개를 서둘러 정리해요.`;
    if (left === 0) return `오늘이 목표일이에요 · 남은 ${rest}개`;
    const pace = left >= 7 ? `주 ${Math.ceil(rest / (left / 7))}개씩` : `하루 ${Math.ceil(rest / left)}개씩`;
    return `목표: 예식 ${GOAL}일 전(${gd})까지 100% · ${left}일 남음 · ${pace} 하면 달성`;
  }
  function goalShort(p) {   // 체크리스트 탭용 짧은 한 줄
    const w = wedding(); if (!w) return '예식 날짜를 입력하세요'; const left = diff(addDays(w, -GOAL), today0()), rest = p.total - p.done;
    if (!rest) return '목표 달성!'; if (left < 0) return `목표일 ${-left}일 지남`; if (left === 0) return '오늘이 목표일';
    return `목표까지 ${left}일 · ${left >= 7 ? `주 ${Math.ceil(rest / (left / 7))}개` : `하루 ${Math.ceil(rest / left)}개`}`;
  }
  const dueLabel = i => {
    const d = due(i);
    if (i.d == null || i.d === '') return '';
    return d ? `${late(i) ? '<em class="late">지남</em> ' : ''}${md(d)} · D-${i.d}` : `D-${i.d}`;
  };

  /* ───────── 비용 계산 (단위: 만원) ───────── */
  const lineTotal = c => (+c.amount || 0) * (+c.qty || 1);   // 단가 × 수량(인원)
  function calc(src = S) {
    const e = src.ev, g = +e.guests || 0, meal = (+e.meal || 0) * g, rent = +e.rental || 0, k = 1 + (e.vat ? .1 : 0);
    const by = id => src.costs.filter(c => c.g === id), sum = L => L.reduce((n, c) => n + lineTotal(c), 0);
    const got = L => L.reduce((n, c) => n + (c.paid ? lineTotal(c) : Math.min(+c.paidAmt || 0, lineTotal(c))), 0);   // 결제 완료 체크 또는 일부 선납(계약금 등)
    const sv = by('hall'), hall = Math.round((rent + meal + sum(sv)) * k), hallPaid = Math.min(hall, Math.round(((e.rentalPaid ? rent : 0) + (e.mealPaid ? meal : 0) + got(sv)) * k) + (+e.hallDep || 0));   // hallDep: 계약금 선납(식대에서 차감)
    const sdm = sum(by('sdm')), sdmPaid = got(by('sdm')), etc = sum(by('etc')), etcPaid = got(by('etc'));
    const total = hall + sdm + etc, paid = hallPaid + sdmPaid + etcPaid;
    return { meal, hall, sdm, etc, total, paid, unpaid: total - paid, left: (+src.budget || 0) - total, by: { hall, sdm, etc } };
  }
  /* 예산 화면은 사본(D)을 고치고, [저장]을 눌러야 S에 반영한다 */
  let D = null;
  const BKEYS = ['rental', 'meal', 'guests', 'vat', 'hallDep', 'rentalPaid', 'mealPaid'];
  const pickB = x => JSON.stringify({ budget: x.budget || 0, ev: Object.fromEntries(BKEYS.map(k => [k, x.ev[k] ?? ''])), costs: x.costs });
  const draft = () => D || (D = JSON.parse(JSON.stringify({ budget: S.budget, ev: S.ev, costs: S.costs })));
  const dirty = () => !!D && pickB(D) !== pickB(S);
  function cleanupPhotos() { for (const [id, p] of Object.entries(S.photos)) if (/^k/.test(p.ref) && !S.costs.some(c => c.id === p.ref)) { delete S.photos[id]; idb.del(id).catch(() => {}); } }   // 지운 비용 줄의 사진 정리
  function commit() { for (const k of BKEYS) S.ev[k] = D.ev[k]; S.budget = D.budget; S.costs = D.costs; D = null; cleanupPhotos(); save(); }

  /* ───────── 화면 ───────── */
  const mapUrl = e => 'https://map.naver.com/p/search/' + encodeURIComponent(e.addr || e.hall);
  const phN = ref => Object.values(S.photos || {}).filter(p => p.ref === ref).length;
  const phLabel = ref => { const n = phN(ref); return n ? ` (${n})` : ''; };
  const row = i => `<li class="it${isDone(i) ? ' on' : ''}"><label class="ck"><input type="checkbox" data-act="tg" data-id="${esc(i.id)}"${isDone(i) ? ' checked' : ''} aria-label="${esc(i.t)} 완료"></label>
    <button type="button" class="tt" data-act="ed" data-id="${esc(i.id)}">${esc(i.t)}${(i.note ?? i.n) ? `<small>${esc(i.note ?? i.n)}</small>` : ''}</button><span class="due">${dueLabel(i)}${phN(i.id) ? (dueLabel(i) ? ' · ' : '') + '사진 ' + phN(i.id) : ''}</span></li>`;
  const byDue = (a, b) => isDone(a) - isDone(b) || (b.d ?? -1) - (a.d ?? -1);

  function homeView() {
    const e = S.ev, w = wedding(), p = progress(), c = calc();
    const dd = w ? diff(w, today0()) : null, ddt = dd == null ? '-' : dd > 0 ? `D-${dd}` : dd === 0 ? 'D-Day' : `D+${-dd}`;
    const next = counted().filter(i => !isDone(i)).sort(byDue).slice(0, 5);
    const backup = (e.date || e.hall || Object.keys(S.done).length) && (!S.backedUp || Date.now() - S.backedUp > 14 * DAY)
      ? `<p class="nudge">${S.backedUp ? `마지막 백업이 ${Math.floor((Date.now() - S.backedUp) / DAY)}일 전이에요.` : '아직 백업한 적이 없어요.'} 데이터는 이 폰에만 저장돼요. <button type="button" class="lk" data-act="backup">지금 백업</button></p>` : '';
    return `
    <section class="card hero" aria-label="결혼 준비 현황">
      <p class="k">예식까지</p>
      <p class="dday">${ddt}</p>
      <p class="s">${w ? `${full(w)}${e.time ? ' ' + esc(e.time) : ''}` : '예식 날짜를 입력해 주세요'}${e.hall ? ' · ' + esc(e.hall) : ''}</p>
      <div class="pct"><b id="pct">${p.pct}%</b><span>결혼 준비 · ${p.done}/${p.total} 완료${p.late ? ` · 기한 지난 ${p.late}개` : ''}</span></div>
      <div class="bar" role="progressbar" aria-valuenow="${p.pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p.pct}%"></i></div>
      <p class="s">${goalText(p)}</p>
    </section>
    ${backup}
    <section class="card"><h2>예식 정보 <button type="button" class="lk" data-act="ev">${e.hall || e.date ? '수정' : '입력'}</button></h2>
      ${e.hall || e.addr || e.date ? `<dl class="kv"><dt>예식장</dt><dd>${esc(e.hall) || '-'}</dd><dt>위치</dt><dd>${e.addr || e.hall ? `<a href="${esc(mapUrl(e))}" target="_blank" rel="noopener">${esc(e.addr) || '지도에서 찾기'}</a>` : '-'}</dd>
        <dt>일시</dt><dd>${w ? full(w) + (e.time ? ' ' + esc(e.time) : '') : '-'}</dd><dt>보증인원</dt><dd>${e.guests ? esc(e.guests) + '명' : '-'}</dd>${e.phone ? `<dt>연락처</dt><dd><a href="tel:${esc(String(e.phone).replace(/[^\d+]/g, ''))}">${esc(e.phone)}</a></dd>` : ''}</dl>`
        : '<p class="s">확정한 예식장 이름 · 위치 · 날짜를 입력하면 기한과 목표일이 자동으로 계산돼요.</p>'}
      <p class="s sp"><button type="button" class="lk" data-act="ph" data-ref="g:hall" data-t="예식장">견적서 · 계약서 사진${phLabel('g:hall')}</button></p>
    </section>
    <section class="card"><h2>지금 할 일 <a class="lk" href="#plan">전체 보기</a></h2>
      ${next.length ? `<ul class="list">${next.map(row).join('')}</ul>` : '<p class="s">남은 항목이 없어요. 준비 완료!</p>'}
    </section>
    <section class="card"><h2>예산 <a class="lk" href="#budget">자세히</a></h2>
      <dl class="kv"><dt>총 예산</dt><dd>${S.budget ? won(S.budget) : '<a href="#budget">입력하기</a>'}</dd><dt>예상 지출</dt><dd>${won(c.total)}</dd>
      <dt>남은 예산</dt><dd class="${S.budget && c.left < 0 ? 'late' : ''}">${S.budget ? won(c.left) : '-'}</dd><dt>결제 완료</dt><dd>${won(c.paid)} · 남은 결제 ${won(c.unpaid)}</dd></dl>
    </section>`;
  }

  let filter = 'all';
  function planView() {
    const p = progress(), all = items();
    const pass = i => filter === 'todo' ? !isDone(i) : filter === 'late' ? late(i) : filter === 'done' ? isDone(i) : true;
    const secs = CATS.map(ct => {
      const L = all.filter(i => i.c === ct.id), shown = L.filter(pass).sort(byDue);
      return `<section class="card"><h2>${esc(ct.t)} <small>${L.filter(isDone).length}/${L.length}${ct.counted ? '' : ' · 준비율 제외'}</small><button type="button" class="lk" data-act="add" data-c="${ct.id}">+ 항목</button></h2>
        ${shown.length ? `<ul class="list">${shown.map(row).join('')}</ul>` : `<p class="s">${L.length ? (filter === 'all' ? '' : '해당하는 항목이 없어요.') : '항목이 없어요.'}</p>`}</section>`;
    }).join('');
    return `<p class="pct inline"><b>${p.pct}%</b><span>준비 ${p.done}/${p.total} · ${goalShort(p)}</span></p>
      <div class="chips" role="group" aria-label="보기">${[['all', '전체'], ['todo', '남은 것'], ['late', `기한 지남 ${p.late}`], ['done', '완료']].map(([k, t]) => `<button type="button" class="chip${filter === k ? ' on' : ''}" data-act="flt" data-k="${k}">${t}</button>`).join('')}</div>${secs}
      <button type="button" class="btn wide" data-act="add" data-c="hall">+ 내 항목 추가</button>`;
  }

  const num = (id, k, v, ph = '') => `<input class="n" type="number" inputmode="decimal" min="0" step="any" data-k="${k}" data-id="${id}" value="${esc(v)}" placeholder="${ph}" aria-label="${k === 'amount' ? '금액(만원)' : ph}">`;
  let bTab = (() => { try { return sessionStorage.getItem('wedding-btab') || 'hall'; } catch { return 'hall'; } })();   // 예산 화면에서 보고 있는 비용 묶음 탭(새로고침해도 유지)
  function budgetView() {
    const B = draft(), e = B.ev, c = calc(B);
    const grip = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg>';
    const crow = r => `<div class="crow item"><button type="button" class="grab" data-drag="${r.id}" aria-label="순서 이동 (끌어서 옮기거나 위·아래 화살표 키)" title="끌어서 순서 바꾸기">${grip}</button>
      <label class="ck"><input type="checkbox" data-k="paid" data-id="${r.id}"${r.paid ? ' checked' : ''} aria-label="결제 완료"></label>
      <input class="l" data-k="label" data-id="${r.id}" value="${esc(r.label)}" placeholder="항목" aria-label="항목 이름">
      <button type="button" class="x" data-act="rm" data-id="${r.id}" aria-label="삭제">×</button>
      <div class="calc">${num(r.id, 'amount', r.amount, '1개 단가(만원)')}<span class="mul">×</span><div class="qty"><button type="button" data-act="qty" data-id="${r.id}" data-d="-1" aria-label="수량 줄이기">−</button><input type="number" inputmode="numeric" min="1" step="1" data-k="qty" data-id="${r.id}" value="${esc(r.qty ?? 1)}" aria-label="수량 또는 인원수"><button type="button" data-act="qty" data-id="${r.id}" data-d="1" aria-label="수량 늘리기">+</button></div><span class="lt" id="lt-${r.id}">= ${won(lineTotal(r))}</span></div>
      <div class="m2"><input class="m" data-k="memo" data-id="${r.id}" value="${esc(r.memo)}" placeholder="업체 · 메모" aria-label="메모">${num(r.id, 'paidAmt', r.paidAmt ?? '', '선납')}
        <button type="button" class="ph" data-act="ph" data-ref="${r.id}" data-t="${esc(r.label || '비용 항목')}" aria-label="영수증 · 견적서 사진">사진${phLabel(r.id)}</button></div></div>`;
    const group = g => `<section class="card"><h2>${g.t} <b id="sum-${g.id}">${won(c.by[g.id])}</b></h2>
      <p class="s"><button type="button" class="lk" data-act="ph" data-ref="g:${g.id}" data-t="${g.t}">견적서 · 계약서 · 영수증 사진${phLabel('g:' + g.id)}</button></p>${g.id === 'hall' ? `
      <div class="crow"><label class="ck"><input type="checkbox" data-ev="rentalPaid"${e.rentalPaid ? ' checked' : ''} aria-label="대관료 결제 완료"></label><span class="l">대관료</span>
        <input class="n" type="number" inputmode="decimal" min="0" step="any" data-ev="rental" value="${esc(e.rental)}" placeholder="만원" aria-label="대관료(만원)"></div>
      <div class="crow meal"><label class="ck"><input type="checkbox" data-ev="mealPaid"${e.mealPaid ? ' checked' : ''} aria-label="식대 결제 완료"></label><span class="l">식대</span>
        <input class="n" type="number" inputmode="decimal" min="0" step="any" data-ev="meal" value="${esc(e.meal)}" placeholder="1인 만원" aria-label="식대 1인(만원)"><span class="x"></span>
        <span class="m">× <input class="g" type="number" inputmode="numeric" min="0" data-ev="guests" value="${esc(e.guests)}" placeholder="보증인원" aria-label="보증인원(명)">명 = <b id="mealsum">${won(c.meal)}</b></span></div>
      <div class="crow dep"><span class="ck"></span><span class="l">계약금 선납</span>
        <input class="n" type="number" inputmode="decimal" min="0" step="any" data-ev="hallDep" value="${esc(e.hallDep ?? '')}" placeholder="만원" aria-label="예식장 계약금 선납(만원)"></div>
      <p class="s">계약금은 식대에서 차감돼요 · 아래는 기타 서비스</p>` : ''}
      ${B.costs.filter(r => r.g === g.id).map(crow).join('')}
      ${g.id === 'hall' ? `<label class="chk"><input type="checkbox" data-ev="vat"${e.vat ? ' checked' : ''}> 부가세 10% 별도 (예식장 합계에 더해 계산)</label>` : ''}
      <button type="button" class="btn" data-act="addc" data-g="${g.id}">+ 항목 추가</button></section>`;
    return `<section class="card"><h2>총 예산</h2>
      <div class="crow tot"><span class="l">총 예산</span>${num('', 'budget', B.budget || '', '만원')}</div>
      <dl class="kv"><dt>예상 지출</dt><dd id="s-total">${won(c.total)}</dd><dt>남은 예산</dt><dd id="s-left" class="${B.budget && c.left < 0 ? 'late' : ''}">${B.budget ? won(c.left) : '-'}</dd>
        <dt>결제 완료</dt><dd id="s-paid">${won(c.paid)}</dd><dt>남은 결제</dt><dd id="s-unpaid">${won(c.unpaid)}</dd></dl>
      <div class="bar"><i id="s-bar" style="width:${B.budget ? Math.min(100, Math.round(c.total / B.budget * 100)) : 0}%"></i></div>
      <p class="s">금액은 <b>1개(1인) 단가</b>이고 수량(인원)을 바꾸면 곱해서 합계에 반영돼요. 체크(□)는 결제 완료, “선납”은 계약금처럼 일부만 낸 금액이에요. 왼쪽 ≡를 끌어서 순서를 바꾸고, 고친 뒤에는 아래 <b>저장</b>을 눌러 주세요. 단위는 만원이에요.</p></section>
      <div class="subtabs" role="tablist" aria-label="비용 묶음">${GROUPS.map(g => `<button type="button" role="tab" class="stab${bTab === g.id ? ' on' : ''}" aria-selected="${bTab === g.id}" data-act="btab" data-g="${g.id}"><span>${g.s}</span><small id="bt-${g.id}">${won(c.by[g.id])}</small></button>`).join('')}</div>
      ${group(GROUPS.find(g => g.id === bTab) || GROUPS[0])}`;
  }
  function updateSums() {
    const B = draft(), c = calc(B), set = (id, t) => { const el = $('#' + id); if (el) el.textContent = t; };
    GROUPS.forEach(g => { set('sum-' + g.id, won(c.by[g.id])); set('bt-' + g.id, won(c.by[g.id])); }); set('mealsum', won(c.meal)); B.costs.forEach(r => set('lt-' + r.id, '= ' + won(lineTotal(r))));
    set('s-total', won(c.total)); set('s-left', B.budget ? won(c.left) : '-'); set('s-paid', won(c.paid)); set('s-unpaid', won(c.unpaid));
    const bar = $('#s-bar'); if (bar) bar.style.width = (B.budget ? Math.min(100, Math.round(c.total / B.budget * 100)) : 0) + '%';
    $('#s-left')?.classList.toggle('late', !!B.budget && c.left < 0);
    syncSave();
  }
  function syncSave() {
    const on = tab === 'budget'; $('#savebar').hidden = !on; document.body.classList.toggle('has-savebar', on); if (!on) return;
    const d = dirty(); $('#saveMsg').textContent = d ? '저장하지 않은 변경이 있어요' : '모두 저장됨'; $('#saveBtn').disabled = !d; $('#saveUndo').disabled = !d;
  }

  /* ───────── 틀 · 이동 ───────── */
  const TABS = [['home', '홈', '<path d="m3 11 9-8 9 8v10H3z"/><path d="M9 21v-7h6v7"/>'], ['plan', '체크리스트', '<path d="m4 6 2 2 3-3M4 14l2 2 3-3M12 7h8M12 15h8"/>'],
    ['budget', '예산', '<rect x="3" y="6" width="18" height="13"/><path d="M3 10h18M7 15h3"/>']];
  const gear = '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>';
  const svg = d => `<svg class="gl" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  document.body.insertAdjacentHTML('beforeend', `
<main class="wrap"><header><h1 id="ttl">결혼 준비</h1></header><div id="view"></div></main>
<nav class="wtab" aria-label="주 메뉴"><div class="in">${TABS.map(([k, t, d]) => `<a class="wt" data-tab="${k}" href="#${k}"><span class="ind">${svg(d)}</span><span>${t}</span></a>`).join('')}
  <button type="button" class="wt" id="wtSet" aria-haspopup="dialog"><span class="ind">${svg(gear)}</span><span>설정</span></button></div></nav>
<dialog id="evdlg" aria-labelledby="evh"><form id="evform" class="edit" method="dialog"><h2 id="evh">예식 정보</h2>
  <div class="suggest"><label>확정한 예식장 이름 <small>이름을 입력하면 검색 결과가 나와요</small><input name="hall" maxlength="60" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="hallSug" aria-autocomplete="list"></label>
    <ul id="hallSug" class="sug" role="listbox" aria-label="예식장 검색 결과" hidden></ul></div>
  <label>위치 (주소)<input name="addr" maxlength="200" autocomplete="off"></label>
  <div class="row2"><label>예식 날짜<input name="date" type="date" required></label><label>시간<input name="time" type="time"></label></div>
  <div class="row2"><label>보증인원 (명)<input name="guests" type="number" inputmode="numeric" min="0"></label><label>예식장 연락처<input name="phone" type="tel" inputmode="tel" maxlength="30"></label></div>
  <div class="foot"><button type="button" class="btn" id="evCancel">취소</button><button type="submit" class="btn primary">저장</button></div></form></dialog>
<dialog id="itdlg" aria-labelledby="ith"><form id="itform" class="edit" method="dialog"><h2 id="ith">항목</h2>
  <label>묶음<select name="c">${CATS.map(c => `<option value="${c.id}">${esc(c.t)}</option>`).join('')}</select></label>
  <label>할 일<input name="t" required maxlength="80" autocomplete="off"></label>
  <label>예식 며칠 전까지 <small>비우면 기한 없음</small><input name="d" type="number" inputmode="numeric" min="0" max="999"></label>
  <label>메모<textarea name="note" rows="2" maxlength="200"></textarea></label>
  <button type="button" class="btn" id="itPhoto" hidden>영수증 · 서류 사진</button>
  <div class="foot"><button type="button" class="btn" id="itDel">삭제</button><button type="button" class="btn" id="itCancel">취소</button><button type="submit" class="btn primary">저장</button></div></form></dialog>
<dialog id="phdlg" aria-labelledby="phh"><div class="edit"><h2 id="phh">사진</h2>
  <p class="s">영수증 · 견적서 · 계약서를 사진으로 보관해요. 사진은 이 폰에만 저장되고, 백업 파일에도 들어가요.</p>
  <div class="thumbs" id="phgrid"></div><p class="s" id="phMsg" aria-live="polite"></p>
  <div class="row"><button type="button" class="btn" id="phCam">카메라로 찍기</button><button type="button" class="btn" id="phPick">앨범에서 선택</button></div>
  <input type="file" id="phF1" accept="image/*" capture="environment" hidden><input type="file" id="phF2" accept="image/*" multiple hidden>
  <div class="foot"><button type="button" class="btn primary" id="phClose">닫기</button></div></div></dialog>
<dialog id="lbdlg" aria-label="사진 크게 보기"><img id="lbimg" alt=""></dialog>
<dialog id="wsheet" aria-labelledby="wsh"><div class="ws"><h2 id="wsh">설정</h2>
  <section><h3>백업</h3><p class="s">데이터는 이 폰의 브라우저에만 저장돼요. 정기적으로 파일로 백업해 두세요.</p>
    <div class="row"><button type="button" class="btn" id="wsExport">내보내기</button><label class="btn">가져오기<input type="file" id="wsImport" accept="application/json" hidden></label></div><p class="s" id="wsMsg" aria-live="polite"></p></section>
  <section><h3>체크리스트</h3><p class="s">지운 기본 항목을 되돌리거나, 체크 표시만 모두 해제할 수 있어요.</p>
    <div class="row"><button type="button" class="btn" id="wsRestore">지운 기본 항목 복원</button><button type="button" class="btn" id="wsUncheck">체크 모두 해제</button></div></section>
  <section><h3>예식장 검색 (선택)</h3><p class="s">예식장 이름으로 주소·전화번호를 찾아 줘요. 카카오 REST API 키를 넣으면 더 정확해요. 키가 없으면 무료 OpenStreetMap 검색을 써서 결과가 적을 수 있어요.</p>
    <div class="keyrow"><input id="wsKey" autocomplete="off" placeholder="카카오 REST API 키 (developers.kakao.com)" aria-label="카카오 REST API 키"><button type="button" class="btn" id="wsKeySave">저장</button></div><p class="s" id="wsKeyMsg" aria-live="polite"></p></section>
  <section><h3>앱 정보</h3><p class="s">버전 <b id="appVer"></b> · 새 기능이 안 보이면 아래 버튼을 눌러 주세요. 저장한 데이터는 지워지지 않아요.</p>
    <div class="row"><button type="button" class="btn" id="wsRefresh">최신 버전으로 새로고침</button></div></section>
  <section><h3>초기화</h3><button type="button" class="btn" id="wsReset">모든 데이터 지우기</button></section>
  <div class="foot"><button type="button" class="btn primary" id="wsClose">닫기</button></div></div></dialog>
<div class="savebar" id="savebar" hidden><span id="saveMsg" aria-live="polite"></span><button type="button" class="btn" id="saveUndo">되돌리기</button><button type="button" class="btn primary" id="saveBtn">저장</button></div>
<div class="toast" id="toast" hidden></div>`);

  let tab = 'home', toastT;
  function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2400); }
  function render() {
    tab = ['home', 'plan', 'budget'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
    $('#view').innerHTML = { home: homeView, plan: planView, budget: budgetView }[tab]();
    $('#ttl').textContent = { home: '결혼 준비', plan: '체크리스트', budget: '예산' }[tab];
    syncSave();
    document.querySelectorAll('.wt[data-tab]').forEach(a => { const on = a.dataset.tab === tab; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  }
  window.addEventListener('hashchange', () => {
    if (tab === 'budget') {   // 예산 화면을 떠날 때 저장하지 않은 변경이 있으면 물어본다
      if (dirty()) { if (confirm('저장하지 않은 예산 변경이 있어요.\n저장할까요? (취소하면 변경을 버려요)')) { commit(); toast('예산을 저장했어요'); } else cleanupPhotos(); }
      D = null;
    }
    render(); window.scrollTo(0, 0);
  });
  window.addEventListener('beforeunload', e => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });
  $('#saveBtn').onclick = () => { if (!dirty()) return; commit(); toast('예산을 저장했어요'); const y = scrollY; render(); scrollTo(0, y); };
  $('#saveUndo').onclick = () => { if (dirty() && confirm('저장하지 않은 변경을 버릴까요?')) { D = null; cleanupPhotos(); const y = scrollY; render(); scrollTo(0, y); } };

  /* ───────── 입력창 ───────── */
  const dlg = id => $('#' + id);
  const close = id => dlg(id).close();
  /* ───────── 예식장 이름 검색 → 선택하면 주소·전화번호 자동 입력 ───────── */
  const KKEY = 'wedding-kakao-key', kakaoKey = () => { try { return localStorage.getItem(KKEY) || ''; } catch { return ''; } };
  async function searchHalls(q) {
    const key = kakaoKey();
    if (key) {
      let r; try { r = await fetch('https://dapi.kakao.com/v2/local/search/keyword.json?size=6&query=' + encodeURIComponent(q), { headers: { Authorization: 'KakaoAK ' + key } }); } catch { throw new Error('카카오 검색에 연결하지 못했어요.'); }
      if (r.status === 401 || r.status === 403) throw new Error('카카오 키가 거부됐어요. 설정에서 키와 “카카오맵” 사용 설정을 확인해 주세요.');
      if (!r.ok) throw new Error('카카오 검색에 실패했어요. 잠시 후 다시 시도해 주세요.');
      return ((await r.json()).documents || []).map(d => ({ name: d.place_name, addr: d.road_address_name || d.address_name || '', phone: d.phone || '', cat: (d.category_name || '').split(' > ').slice(-1)[0] }));
    }
    let r; try { r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=6&countrycodes=kr&addressdetails=1&accept-language=ko&q=' + encodeURIComponent(q)); } catch { throw new Error('검색에 연결하지 못했어요.'); }
    if (!r.ok) throw new Error('검색에 실패했어요. 잠시 후 다시 시도해 주세요.');
    return (await r.json()).map(d => { const a = d.address || {}; return { name: d.name || (d.display_name || '').split(',')[0].trim(), phone: '', cat: '',
      addr: [a.state, a.city || a.county, a.borough || a.city_district, a.suburb, a.road, a.house_number].filter(Boolean).join(' ') || d.display_name }; });
  }
  let sugTimer = 0, sugSeq = 0, sugList = [];
  const sug = () => $('#hallSug');
  function showSug(html) { const u = sug(); u.innerHTML = html; u.hidden = !html; $('#evform').hall.setAttribute('aria-expanded', String(!!html)); }
  $('#evform').hall.addEventListener('input', e => {
    clearTimeout(sugTimer); const q = e.target.value.trim(), my = ++sugSeq;
    if (q.length < 2) { showSug(''); return; }
    showSug('<li class="note">검색 중…</li>');
    sugTimer = setTimeout(async () => {
      try {
        const L = await searchHalls(q); if (my !== sugSeq) return; sugList = L;
        showSug(L.length ? L.map((h, i) => `<li role="option"><button type="button" data-sug="${i}"><b>${esc(h.name)}</b><span>${esc(h.addr)}${h.phone ? ' · ' + esc(h.phone) : ''}${h.cat ? ' · ' + esc(h.cat) : ''}</span></button></li>` ).join('') : '<li class="note">검색 결과가 없어요. 직접 입력해 주세요.</li>');
      } catch (err) { if (my === sugSeq) showSug(`<li class="note">${esc(err.message)}</li>`); }
    }, 350);
  });
  sug().addEventListener('click', e => {
    const b = e.target.closest('[data-sug]'); if (!b) return; const h = sugList[+b.dataset.sug], f = $('#evform');
    f.hall.value = h.name; if (h.addr) f.addr.value = h.addr; if (h.phone) f.phone.value = h.phone;
    sugSeq++; showSug(''); f.date.focus();
  });
  dlg('evdlg').addEventListener('cancel', e => { if (!sug().hidden) { e.preventDefault(); sugSeq++; showSug(''); } });   // Esc: 결과 목록만 닫기
  $('#evform').hall.addEventListener('blur', () => setTimeout(() => { if (!sug().contains(document.activeElement)) { sugSeq++; showSug(''); } }, 150));
  function openEv() { const f = $('#evform'); for (const k of ['hall', 'addr', 'date', 'time', 'guests', 'phone']) f[k].value = S.ev[k] ?? ''; sugSeq++; showSug(''); dlg('evdlg').showModal(); }
  $('#evCancel').onclick = () => close('evdlg');
  $('#evform').onsubmit = e => {
    e.preventDefault(); const f = $('#evform');
    for (const k of ['hall', 'addr', 'date', 'time', 'phone']) S.ev[k] = f[k].value.trim();
    S.ev.guests = f.guests.value === '' ? '' : Math.max(0, Math.round(+f.guests.value));
    save(); close('evdlg'); render();
  };
  let editing = null;   // 항목 id (없으면 새 항목)
  function openItem(id, c) {
    editing = id; const f = $('#itform'), i = id ? items().find(x => x.id === id) : null;
    $('#ith').textContent = i ? '항목 수정' : '항목 추가';
    f.c.value = i ? i.c : c || 'hall'; f.t.value = i ? i.t : ''; f.d.value = i ? (i.d ?? '') : 30; f.note.value = i ? (i.note ?? i.n ?? '') : '';
    $('#itDel').hidden = !i; $('#itPhoto').hidden = !i; if (i) $('#itPhoto').textContent = '영수증 · 서류 사진' + phLabel(i.id); dlg('itdlg').showModal();
  }
  $('#itCancel').onclick = () => close('itdlg');
  $('#itDel').onclick = () => {
    if (!confirm('이 항목을 지울까요?')) return;
    if (BASE.some(b => b.id === editing)) S.removed.push(editing); else S.custom = S.custom.filter(c => c.id !== editing);
    delete S.done[editing]; dropPhotos(editing); save(); close('itdlg'); render();
  };
  $('#itform').onsubmit = e => {
    e.preventDefault(); const f = $('#itform'), v = { c: f.c.value, t: f.t.value.trim(), d: f.d.value === '' ? null : Math.round(+f.d.value), note: f.note.value.trim() };
    if (!v.t) return;
    if (!editing) S.custom.push({ id: 'c' + Date.now().toString(36), ...v });
    else if (BASE.some(b => b.id === editing)) S.edit[editing] = v;
    else Object.assign(S.custom.find(c => c.id === editing), v);
    save(); close('itdlg'); render();
  };

  /* ───────── 사진 보관 (영수증 · 견적서 · 계약서): 파일은 IndexedDB, 목록은 S.photos ───────── */
  const idb = { db: null,
    open() { return this.db || (this.db = new Promise((ok, no) => { const r = indexedDB.open('wedding-photos-v1', 1); r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })); },
    async run(mode, fn) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction('p', mode); let out; const q = fn(t.objectStore('p')); if (q) q.onsuccess = () => { out = q.result; }; t.oncomplete = () => ok(out); t.onerror = () => no(t.error); }); },
    put(rec) { return this.run('readwrite', s => s.put(rec)); }, get(id) { return this.run('readonly', s => s.get(id)); }, del(id) { return this.run('readwrite', s => s.delete(id)); }, clear() { return this.run('readwrite', s => s.clear()); }
  };
  const dropPhotos = ref => { for (const [id, p] of Object.entries(S.photos)) if (p.ref === ref) { delete S.photos[id]; idb.del(id).catch(() => {}); } };
  // 큰 사진은 긴 변 1600px JPEG로 줄여 저장 공간을 아낀다 (글씨가 읽히는 크기)
  async function shrinkPhoto(file) {
    let bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { bmp = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); }); }
    const w = bmp.width, h = bmp.height, k = Math.min(1, 1600 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('toBlob'))), 'image/jpeg', .8));
  }
  let phRef = null, phUrls = [];
  async function drawPhotos() {
    phUrls.forEach(URL.revokeObjectURL); phUrls = [];
    const ids = Object.entries(S.photos).filter(([, p]) => p.ref === phRef).sort((a, b) => a[1].ts - b[1].ts).map(([id]) => id), cells = [];
    for (const id of ids) { try { const rec = await idb.get(id); if (!rec) continue; const u = URL.createObjectURL(rec.blob); phUrls.push(u);
      cells.push(`<div class="th"><button type="button" data-v="${u}" aria-label="사진 크게 보기"><img src="${u}" alt="" loading="lazy"></button><button type="button" class="x" data-del="${id}" aria-label="사진 지우기">×</button></div>`); } catch {} }
    $('#phgrid').innerHTML = cells.join('') || '<p class="s">아직 사진이 없어요.</p>';
  }
  function openPhotos(ref, title) {
    phRef = ref; $('#phh').textContent = `사진 · ${title}`; $('#phMsg').textContent = '';
    if (!window.indexedDB) { $('#phMsg').textContent = '이 브라우저에서는 사진을 저장할 수 없어요.'; }
    drawPhotos(); dlg('phdlg').showModal();
  }
  async function addPhotos(files) {
    const m = $('#phMsg'); let n = 0, bad = 0;
    for (const f of files) {
      if (!/^image\//.test(f.type)) { bad++; continue; }
      try { m.textContent = `사진 저장 중… (${n + 1}/${files.length})`; const blob = await shrinkPhoto(f), id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        await idb.put({ id, ref: phRef, ts: Date.now(), blob }); S.photos[id] = { ref: phRef, ts: Date.now() }; n++; save(); }
      catch { bad++; }
    }
    m.textContent = bad ? `${n}장 저장, ${bad}장은 저장하지 못했어요.` : `${n}장 저장했어요.`; drawPhotos();
  }
  $('#phCam').onclick = () => $('#phF1').click(); $('#phPick').onclick = () => $('#phF2').click();
  for (const id of ['#phF1', '#phF2']) $(id).onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) addPhotos(fs); };
  $('#phgrid').addEventListener('click', async e => {
    const v = e.target.closest('[data-v]'), d = e.target.closest('[data-del]');
    if (v) { $('#lbimg').src = v.dataset.v; dlg('lbdlg').showModal(); }
    else if (d && confirm('이 사진을 지울까요?')) { const id = d.dataset.del; delete S.photos[id]; save(); try { await idb.del(id); } catch {} drawPhotos(); }
  });
  dlg('lbdlg').addEventListener('click', () => close('lbdlg'));
  $('#phClose').onclick = () => close('phdlg');
  dlg('phdlg').addEventListener('close', () => { phUrls.forEach(URL.revokeObjectURL); phUrls = []; const ip = $('#itPhoto'); if (ip && !ip.hidden && editing) ip.textContent = '영수증 · 서류 사진' + phLabel(editing); render(); });
  $('#itPhoto').onclick = () => { const i = items().find(x => x.id === editing); if (i) openPhotos(editing, i.t); };

  /* ───────── 화면 안 동작 (이벤트 위임) ───────── */
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-act]'); if (!t) return;
    const a = t.dataset.act, id = t.dataset.id;
    if (a === 'ed') openItem(id); else if (a === 'add') openItem(null, t.dataset.c); else if (a === 'ev') openEv(); else if (a === 'ph') openPhotos(t.dataset.ref, t.dataset.t);
    else if (a === 'flt') { filter = t.dataset.k; render(); }
    else if (a === 'backup') exportData();
    else if (a === 'addc') { draft().costs.push({ id: 'k' + Date.now().toString(36), g: t.dataset.g, label: '', amount: '', qty: 1, paid: false, memo: '' }); render(); const L = [...document.querySelectorAll('input.l[data-k=label]')]; L[L.length - 1]?.focus(); }
    else if (a === 'btab') { bTab = t.dataset.g; try { sessionStorage.setItem('wedding-btab', bTab); } catch {} const y = scrollY; render(); scrollTo(0, y); }
    else if (a === 'qty') { const r = draft().costs.find(c => c.id === id); r.qty = Math.max(1, Math.round((+r.qty || 1) + +t.dataset.d)); t.parentElement.querySelector('input').value = r.qty; updateSums(); }
    else if (a === 'rm') { const r = draft().costs.find(c => c.id === id); if (r && confirm(`“${r.label || '이 항목'}”을(를) 지울까요?${phN(r.id) ? ' 붙인 사진도 저장하면 함께 지워져요.' : ''}`)) { D.costs = D.costs.filter(c => c !== r); render(); } }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.act === 'tg') {
      if (t.checked) S.done[t.dataset.id] = Date.now(); else delete S.done[t.dataset.id];
      save(); const y = scrollY; render(); scrollTo(0, y);
      if (progress().pct === 100) toast('목표 달성! 모든 준비를 마쳤어요.');
    } else if (t.dataset.k === 'paid') { draft().costs.find(c => c.id === t.dataset.id).paid = t.checked; updateSums(); }
    else if (t.dataset.ev && t.type === 'checkbox') { draft().ev[t.dataset.ev] = t.checked; updateSums(); }
  });
  document.addEventListener('input', e => {
    const t = e.target, k = t.dataset.k, ev = t.dataset.ev;
    if (ev && t.type !== 'checkbox') { draft().ev[ev] = t.value; updateSums(); }
    else if (k === 'budget') { draft().budget = +t.value || 0; updateSums(); }
    else if (k && t.dataset.id) { const r = draft().costs.find(c => c.id === t.dataset.id); if (r && k !== 'paid') { r[k] = t.value; if (k === 'amount' || k === 'paidAmt' || k === 'qty') updateSums(); else syncSave(); } }
  });

  /* ───────── 설정 · 백업 ───────── */
  const msg = (t, err) => { const m = $('#wsMsg'); m.textContent = t; m.className = 's' + (err ? ' err' : ''); };
  $('#appVer').textContent = window.APP_VER || '';
  $('#wsRefresh').onclick = async () => {   // 앱 파일 캐시와 서비스워커만 지우고 다시 불러온다 (예식 정보·체크·예산·사진은 그대로)
    msg('새로 불러오는 중…');
    try { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); } catch {}
    const urls = [location.href, ...[...document.querySelectorAll('link[rel=stylesheet][href], script[src]')].map(e => e.href || e.src)];
    await Promise.all(urls.map(u => fetch(u, { cache: 'reload' }).catch(() => {})));   // 브라우저 HTTP 캐시도 새 파일로 갱신
    location.reload();
  };
  $('#wtSet').onclick = () => { msg(''); dlg('wsheet').showModal(); };
  $('#wsClose').onclick = () => close('wsheet');
  dlg('wsheet').addEventListener('click', e => { if (e.target === dlg('wsheet')) close('wsheet'); });
  const toData = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
  /* 비용 줄 순서: 왼쪽 손잡이를 끌어서 옮긴다 (손가락·마우스). 키보드는 손잡이에서 위·아래 화살표 */
  let drag = null;
  function dragTick() {
    if (!drag) return;
    const y = drag.y, M = 90; if (y < M) scrollBy(0, -Math.ceil((M - y) / 6)); else if (y > innerHeight - 150) scrollBy(0, Math.ceil((y - (innerHeight - 150)) / 6));   // 가장자리에서 자동 스크롤
    drag.row.style.transform = `translateY(${y - drag.y0 + (scrollY - drag.s0)}px)`;
    let over = null, pos = 'after';
    for (const r of drag.rows) { if (r === drag.row) continue; const q = r.getBoundingClientRect(); if (y < q.top + q.height / 2) { over = r; pos = 'before'; break; } over = r; }
    drag.rows.forEach(r => r.classList.remove('drop-before', 'drop-after')); drag.over = over; drag.pos = pos; if (over) over.classList.add('drop-' + pos);
    drag.raf = requestAnimationFrame(dragTick);
  }
  document.addEventListener('pointerdown', e => {
    const h = e.target.closest('[data-drag]'); if (!h || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault(); const row = h.closest('.crow.item'), rows = [...row.closest('.card').querySelectorAll('.crow.item')];
    drag = { id: h.dataset.drag, row, rows, h, pid: e.pointerId, y: e.clientY, y0: e.clientY, s0: scrollY, over: null, pos: 'after' };
    row.classList.add('dragging'); document.body.classList.add('dragging-rows'); try { h.setPointerCapture(e.pointerId); } catch {} dragTick();
  });
  document.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.pid) drag.y = e.clientY; });
  const endDrag = (e, ok) => {
    if (!drag || e.pointerId !== drag.pid) return; cancelAnimationFrame(drag.raf);
    const { id, over, pos, row, rows } = drag; drag = null; document.body.classList.remove('dragging-rows');
    rows.forEach(r => r.classList.remove('drop-before', 'drop-after')); row.classList.remove('dragging'); row.style.transform = '';
    if (!ok || !over) return;
    const L = draft().costs, from = L.findIndex(c => c.id === id), item = L[from], tid = over.querySelector('[data-drag]').dataset.drag;
    L.splice(from, 1); let to = L.findIndex(c => c.id === tid); if (pos === 'after') to++; L.splice(to, 0, item);
    const y = scrollY; render(); scrollTo(0, y); document.querySelector(`[data-drag="${id}"]`)?.focus(); syncSave();
  };
  document.addEventListener('pointerup', e => endDrag(e, true)); document.addEventListener('pointercancel', e => endDrag(e, false));
  document.addEventListener('keydown', e => { const h = e.target.closest?.('[data-drag]'); if (h && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); moveRow(h.dataset.drag, e.key === 'ArrowUp' ? -1 : 1); } });
  function moveRow(id, d) {
    const L = draft().costs, i = L.findIndex(c => c.id === id), g = L[i].g; let j = i + d;
    while (j >= 0 && j < L.length && L[j].g !== g) j += d;
    if (j < 0 || j >= L.length) return;
    [L[i], L[j]] = [L[j], L[i]]; const y = scrollY; render(); scrollTo(0, y);
    document.querySelector(`[data-drag="${id}"]`)?.focus();
  }
  async function exportData() {
    S.backedUp = Date.now(); save();
    const photos = []; for (const [id, p] of Object.entries(S.photos)) { try { const rec = await idb.get(id); if (rec) photos.push({ id, ref: p.ref, ts: p.ts, data: await toData(rec.blob) }); } catch {} }
    const data = { app: 'wedding', version: 3, exportedAt: new Date().toISOString(), plan: S, photos };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = 'wedding-backup.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000); msg('백업 파일을 저장했어요.'); toast('백업 파일을 저장했어요'); render();
  }
  $('#wsExport').onclick = exportData;
  $('#wsImport').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const d = JSON.parse(await f.text()); let next = null;
      if (d && d.plan && typeof d.plan === 'object' && Array.isArray(d.plan.costs)) { next = Object.assign(blank(), d.plan); next.ev = Object.assign(blank().ev, d.plan.ev); }
      else if (d && d.roadmap && /^\d{4}-\d{2}-\d{2}$/.test(d.roadmap.date || '')) { next = JSON.parse(JSON.stringify(S)); next.ev.date = d.roadmap.date; if (+d.roadmap.budget > 0) next.budget = +d.roadmap.budget; }   // 이전 버전 백업은 날짜·예산만
      if (!next) throw 0;
      if (!confirm('현재 기록을 백업 파일의 내용으로 바꿀까요?')) return;
      const ph = Array.isArray(d.photos) ? d.photos.filter(x => x && x.id && typeof x.data === 'string' && x.data.startsWith('data:image/')) : [];
      if (ph.length || Object.keys(S.photos).length) { try { await idb.clear(); } catch {} }
      next.photos = {}; for (const x of ph) { try { await idb.put({ id: x.id, ref: x.ref, ts: x.ts || Date.now(), blob: await (await fetch(x.data)).blob() }); next.photos[x.id] = { ref: x.ref, ts: x.ts || Date.now() }; } catch {} }
      S = next; D = null; save(); render(); msg(ph.length ? `가져왔어요. (사진 ${ph.length}장 포함)` : '가져왔어요.');
    } catch { msg('올바른 백업 파일이 아니에요.', true); }
  };
  $('#wsRestore').onclick = () => { S.removed = []; save(); render(); msg('지운 기본 항목을 되돌렸어요.'); };
  $('#wsUncheck').onclick = () => { if (confirm('체크 표시를 모두 해제할까요?')) { S.done = {}; save(); render(); msg('체크를 모두 해제했어요.'); } };
  $('#wsKeySave').onclick = async () => {
    const v = $('#wsKey').value.trim(), m = $('#wsKeyMsg'), btn = $('#wsKeySave'), set = (t, err) => { m.textContent = t; m.className = 's' + (err ? ' err' : ''); };
    try { v ? localStorage.setItem(KKEY, v) : localStorage.removeItem(KKEY); } catch {}
    if (!v) return set('키를 지웠어요. 무료 OpenStreetMap 검색을 써요.');
    btn.disabled = true; set('키를 확인하는 중…');
    try { const r = await fetch('https://dapi.kakao.com/v2/local/search/keyword.json?size=1&query=' + encodeURIComponent('웨딩홀'), { headers: { Authorization: 'KakaoAK ' + v } });
      set(r.ok ? '연결됐어요. 이제 예식장 이름 검색에 카카오를 써요.' : r.status === 401 || r.status === 403 ? '키가 거부됐어요. REST API 키인지, 카카오맵 사용 설정이 켜져 있는지 확인해 주세요.' : `키를 저장했어요. 지금은 확인하지 못했어요(${r.status}).`, !r.ok && (r.status === 401 || r.status === 403)); }
    catch { set('키를 저장했어요. 네트워크 문제로 확인은 못 했어요.'); }
    btn.disabled = false;
  };
  $('#wtSet').addEventListener('click', () => { $('#wsKey').value = kakaoKey(); $('#wsKeyMsg').textContent = ''; });
  $('#wsReset').onclick = () => { if (confirm('예식 정보·체크·예산·사진 등 모든 데이터를 지울까요? 되돌릴 수 없어요.')) { idb.clear().catch(() => {}); D = null; S = blank(); save(); render(); close('wsheet'); } };

  render();
})();

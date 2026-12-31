'use strict';
/* ===== 현황판: 카드, 차트, 지원자 목록 ===== */
const COLORS = ['#2563eb', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#64748b'];
const TOPIK_COLOR = { 6: '#059669', 5: '#2563eb', 4: '#2563eb', 3: '#ea580c', 2: '#ea580c', 1: '#8b5cf6' };
const PAGE_SIZE = 100;

const cnt = st => S.apps.filter(a => a.status === st && !(typeof isSample === 'function' && isSample(a))).length;
/* 접수취소·등록취소된 지원자는 통계·차트·기본 목록에서 뺍니다 */
/* 통계용: 취소자와 테스트용 샘플은 빼고 셉니다 */
const activeApps = () => S.apps.filter(a => !CANCEL_STATUSES.includes(a.status) && !(typeof isSample === 'function' && isSample(a)));
/* 지원자 전체 정보(서류·연락처·전형 등)를 불러온 계정인지.
   원장·학과장은 면접 대상자 전용 보기(interview_targets)에서 일부 칸만 받으므로 전체 정보가 아님
   (그 보기에 지원경로 칸이 추가되어도 판단이 바뀌지 않도록 권한으로 판단) */
const hasFull = a => can.broad() && 'route' in a;

function requiredDocCodes(a) {
  return S.docTypes.filter(d => docRequired(d, a)).map(d => d.code);
}
/* 제출서류 체크리스트에서 아직 받지 않은 필수 서류 (이름 목록) */
function missingDocs(a) {
  if (!can.broad()) return [];
  return S.docTypes.filter(d => docRequired(d, a) && !(S.docs[a.id] && S.docs[a.id][d.code] && S.docs[a.id][d.code].received)).map(d => d.name_ko || d.code);
}
function docProgress(a) {
  const req = requiredDocCodes(a);
  const got = req.filter(c => S.docs[a.id] && S.docs[a.id][c] && S.docs[a.id][c].received).length;
  return { need: req.length, got };
}
function orderOf(a) {
  const iv = S.interviews[a.id];
  const v = iv && iv.order_no != null ? iv.order_no : a.order_no;
  return v == null ? null : v;
}

function renderDash() {
  const total = activeApps().length;
  const kindN = k => activeApps().filter(a => a.admission_kind === k).length;
  const passed = cnt('최종합격'), reg = cnt('등록완료');
  const regRate = passed + reg ? (reg / (passed + reg) * 100).toFixed(1) : '0.0';
  const cards = [
    { st: '', l: '총 지원자 수', n: total, s: `<b>신입학 ${kindN('신입학')}명</b> · <b>편입학 ${kindN('편입학')}명</b>`, c: '#2563eb' },
    { st: '서류심사', l: '서류 심사중', n: cnt('서류심사'), s: '입학자격 및 아포스티유 확인', c: '#0ea5e9' },
    { st: '보완요청', l: '서류 보완요청', n: cnt('보완요청'), s: '잔고증명 / 성적표 등 미비', c: '#ea580c' },
    { st: '면접심사', l: '면접 대상자', n: cnt('면접심사'), s: '구술면접 및 화상 심사', c: '#7c3aed' },
    { st: '최종합격', l: '최종 합격자', n: passed, s: '합격통지서·등록금고지서 발급 대상', c: '#059669' },
    { st: '등록완료', l: '등록 완료자', n: reg, s: `등록률 ${regRate}% (합격자 대비)`, c: '#0d9488' },
    { st: '등록취소', l: '등록 취소', n: cnt('등록취소'), s: '등록완료 후 취소 · 통계에서 제외', c: '#be185d' },
    { st: '접수취소', l: '접수 취소', n: cnt('접수취소'), s: '지원 철회 · 통계에서 제외', c: '#6b7280' }
  ].map(c => `<button class="stat ${!S.f.lang && S.f.status === c.st && (c.st || !S.f.status) ? 'on' : ''}" style="--c:${c.c}" onclick="cardFilter('${c.st}')">
      <div class="l"><i></i>${c.l}</div><div class="n">${c.n}</div><div class="s">${c.s}</div></button>`).join('')
    + (can.broad() ? langCardHtml() : '');

  $('#main').innerHTML = `
    <section class="cards">${cards}</section>
    ${fixPanelHtml()}
    <section class="panels">${chartsHtml()}</section>
    <section class="panel" id="listPanel">
      ${filtersHtml()}
      <div class="notice">[${esc(ROLE_LABEL[S.role])}${S.role === 'dept' ? ' · ' + esc(scopeLabel()) : ' (전체 학과)'}] 권한으로 로그인되었습니다. ${roleNotice()}</div>
      <div class="list-head"><div id="resultCount" class="muted"></div><div style="display:flex;gap:8px;flex-wrap:wrap">${listButtons()}</div></div>
      <div id="d2Strip"></div>
      <div class="tbl-wrap"><table class="tbl list"><thead id="thead"></thead><tbody id="tbody"></tbody></table></div>
      <div class="more" id="more"></div>
    </section>`;
  renderTable();
}
function roleNotice() {
  switch (S.role) {
    case 'admin': return '전체 지원자 열람, 심사진행상태 수정, 면접 순서 지정 등 모든 관리 권한이 활성화되었습니다.';
    case 'staff': return '지원자 입력·수정, 서류 확인, 문서 발급이 가능합니다. 합격·불합격 결정과 면접 순서 지정은 총괄관리자가 합니다.';
    case 'viewer': return '조회만 가능합니다.';
    case 'director': return '전 학과의 지원 현황을 조회하고 면접평가표를 작성할 수 있습니다.';
    default: return '소속 학과 지원자만 조회하고 면접평가표를 작성할 수 있습니다.';
  }
}
function listButtons() {
  const b = [];
  b.push(`<button class="btn ok" onclick="openPassMatrix()">합격자 현황 (학과·국적별)</button>`);
  b.push(`<button class="btn pur" onclick="switchTab('eval')">면접평가표 (전체 평가)</button>`);
  if (can.admin()) b.push(`<button class="btn blue" onclick="openOrderModal()">면접 순서 지정</button>`);
  if (can.broad()) b.push(`<button class="btn blue" onclick="openStay()">입국 · 기숙사 입실 조사</button>`);
  if (can.edit()) b.push(`<button class="btn blue" onclick="openMailModal()">안내 메일 발송</button>`);
  if (S.role === 'admin' || S.role === 'staff' || S.role === 'director') b.push(`<button class="btn" onclick="switchTab('eval');printEvalSheet()">면접평가표 인쇄</button>`);
  return b.join('');
}

/* ---------- 차트 ---------- */
function chartsHtml() {
  const apps = activeApps(), total = apps.length;
  // 국가 색: 전체 지원자 기준 상위 6개국에 고정 색, 나머지는 회색(기타) — 두 그래프에서 같은 색을 씁니다
  const natAll = {};
  apps.forEach(a => { natAll[a.nationality || '미상'] = (natAll[a.nationality || '미상'] || 0) + 1; });
  const natRank = Object.entries(natAll).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko')).map(([k]) => k);
  const OTHER = COLORS[6];
  const natColor = k => { const r = natRank.indexOf(k); return r >= 0 && r < 6 ? COLORS[r] : OTHER; };
  // 국적 원그래프 (학과 선택 가능)
  const deptIds = [...new Set(apps.map(a => a.department_id))];
  if (S.dashDept && !deptIds.some(id => String(id) === String(S.dashDept))) S.dashDept = '';
  const sub = S.dashDept ? apps.filter(a => String(a.department_id) === String(S.dashDept)) : apps;
  const subTotal = sub.length;
  const nat = {};
  sub.forEach(a => { nat[a.nationality || '미상'] = (nat[a.nationality || '미상'] || 0) + 1; });
  let items = Object.entries(nat).map(([k, n]) => ({ k, n, c: natColor(k) })).sort((a, b) => b.n - a.n || natRank.indexOf(a.k) - natRank.indexOf(b.k));
  if (items.length > 7 || items.some(x => x.c === OTHER)) {
    const keep = items.filter(x => x.c !== OTHER).slice(0, 6), rest = items.filter(x => !keep.includes(x));
    items = keep.concat(rest.length ? [{ k: '기타', n: rest.reduce((t, x) => t + x.n, 0), c: OTHER, list: rest.map(x => `${x.k} ${x.n}`).join(', ') }] : []);
  }
  const R = 54, CIRC = 2 * Math.PI * R; let off = 0;
  const segs = items.map(it => {
    const len = subTotal ? it.n / subTotal * CIRC : 0;
    const s = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${it.c}" stroke-width="22" stroke-dasharray="${len} ${CIRC - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"><title>${esc(it.k)} ${it.n}명</title></circle>`;
    off += len; return s;
  }).join('');
  const donut = `<svg viewBox="0 0 140 140" class="donut"><circle r="${R}" cx="70" cy="70" fill="none" stroke="var(--line)" stroke-width="22"/>${segs}
    <text x="70" y="70" text-anchor="middle" class="dn">${subTotal}</text><text x="70" y="86" text-anchor="middle" class="dl">${S.dashDept ? '학과 지원자' : '총 지원자'}</text></svg>`;
  const legend = items.map(it => `<div ${it.list ? `title="${esc(it.list)}"` : ''}><span><i style="background:${it.c}"></i>${esc(it.k)}</span><b>${it.n}명 <span class="muted">(${subTotal ? Math.round(it.n / subTotal * 100) : 0}%)</span></b></div>`).join('');
  const deptSel = `<select class="dash-dept" onchange="S.dashDept=this.value;renderDash()"><option value="">전체 학과</option>${deptIds.map(id => ({ id, nm: deptName(id) })).sort((a, b) => a.nm.localeCompare(b.nm, 'ko'))
    .map(d => `<option value="${d.id}" ${String(S.dashDept) === String(d.id) ? 'selected' : ''}>${esc(d.nm)}</option>`).join('')}</select>`;
  // 학과별: 국가별로 나눈 막대 + 국가별 인원
  const dc = {};
  apps.forEach(a => { (dc[a.department_id] = dc[a.department_id] || []).push(a); });
  const top = Object.entries(dc).map(([id, list]) => ({ id, n: list.length, list })).sort((a, b) => b.n - a.n || deptName(Number(a.id)).localeCompare(deptName(Number(b.id)), 'ko'));
  const max = top.length ? top[0].n : 1;
  const bars = top.map((t, i) => {
    const cnt = {};
    t.list.forEach(a => { cnt[a.nationality || '미상'] = (cnt[a.nationality || '미상'] || 0) + 1; });
    const ns = Object.entries(cnt).sort((a, b) => b[1] - a[1] || natRank.indexOf(a[0]) - natRank.indexOf(b[0]));
    const segsB = ns.map(([k, n]) => `<b style="width:${n / max * 100}%;background:${natColor(k)}" title="${esc(k)} ${n}명"></b>`).join('');
    const on = String(S.dashDept) === String(t.id);
    return `<div class="bar dbar ${on ? 'on' : ''}" onclick="S.dashDept=${on ? "''" : `'${t.id}'`};renderDash()" title="눌러서 국적별 분포 보기">
      <div class="row"><span>${i + 1}&nbsp; ${esc(deptName(Number(t.id)))}</span><span>${t.n}명</span></div>
      <div class="tr stack">${segsB}</div>
      <div class="nat-line">${ns.map(([k, n]) => `<span><i style="background:${natColor(k)}"></i>${esc(k)} ${n}</span>`).join('')}</div></div>`;
  }).join('') || '<div class="muted">데이터가 없습니다</div>';
  // TOPIK
  const lv = {}; apps.forEach(a => { if (a.topik_level) lv[a.topik_level] = (lv[a.topik_level] || 0) + 1; });
  const tpRow = (tag, color, n) => `<div class="tp"><span class="tag" style="background:${color}">${tag}</span><div class="tr"><b style="width:${total ? n / total * 100 : 0}%;background:${color}"></b></div><span><b>${n}명</b> <span class="muted small">(${total ? Math.round(n / total * 100) : 0}%)</span></span></div>`;
  const tp = [6, 5, 4, 3, 2, 1].map(l => tpRow(`TOPIK ${l}급`, TOPIK_COLOR[l], lv[l] || 0)).join('')
    + tpRow('TOPIK 없음', '#94a3b8', apps.filter(a => !a.topik_level).length);
  const kv = {}; apps.forEach(a => { if (a.kiip_level != null) kv[a.kiip_level] = (kv[a.kiip_level] || 0) + 1; });
  const kp = S.hasCol && S.hasCol.kiip_level ? '<div class="tp-sub">사회통합프로그램(KIIP)</div>' + [5, 4, 3, 2, 1, 0].filter(l => kv[l]).map(l => tpRow(`사회통합 ${l}단계`, '#0d9488', kv[l])).join('')
    + tpRow('사회통합 없음', '#94a3b8', apps.filter(a => a.kiip_level == null).length) : '';
  return `
   <div class="panel"><h3>국적별 지원 분포 ${deptSel}</h3><div class="donut-wrap">${donut}<div class="legend">${legend || '<span class="muted">데이터가 없습니다</span>'}</div></div></div>
   <div class="panel"><h3>학과별 지원 현황 <small>국가별 인원 · 학과를 누르면 왼쪽에 국적 분포</small></h3><div class="bars scroll">${bars}</div></div>
   <div class="panel"><h3>한국어 어학 현황 <small>TOPIK 급수 · 사회통합프로그램 단계별 인원</small></h3>${tp}${kp}</div>`;
}

/* ---------- 필터 / 검색 ---------- */
function opt(v, label, cur) { return `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(label)}</option>`; }
function filtersHtml() {
  const f = S.f;
  const nats = Array.from(new Set(S.apps.map(a => a.nationality))).sort();
  const schols = Array.from(new Set(S.apps.map(a => a.scholarship_type).filter(Boolean))).sort();
  const deptIds = Array.from(new Set(S.apps.map(a => a.department_id)));
  const agIds = Array.from(new Set(S.apps.map(a => a.agency_id).filter(Boolean)));
  const agName = id => ((S.agencies || []).find(x => x.id === id) || {}).name || `유학원 #${id}`;
  const ags = agIds.map(id => ({ id, nm: agName(id) })).sort((x, y) => x.nm.localeCompare(y.nm, 'ko'));
  return `<div class="filters"><input class="search" id="q" placeholder="지원자 성명, 영문명, 접수번호 검색..." value="${esc(f.q)}" oninput="onSearch(this.value)">
    <button class="btn sm" onclick="resetFilters()">필터 초기화</button></div>
   <div class="filters">
    <select onchange="setFilter('status',this.value)"><option value="">상태</option>${STATUSES.map(s => opt(s, s, f.status)).join('')}</select>
    <select onchange="setFilter('kind',this.value)"><option value="">입학구분</option>${['신입학', '편입학'].map(s => opt(s, s, f.kind)).join('')}</select>
    <select onchange="setFilter('qual',this.value)"><option value="">전형구분</option>${S.quals.map(q => opt(q.code, q.name_ko, f.qual)).join('')}</select>
    <select onchange="setFilter('nat',this.value)"><option value="">국적</option>${nats.map(n => opt(n, n, f.nat)).join('')}</select>
    <select onchange="setFilter('dept',this.value)"><option value="">지원학과 (전체 전공)</option>${deptIds.map(id => opt(id, deptName(id), f.dept)).join('')}</select>
    ${can.broad() ? `<select onchange="setFilter('route',this.value)"><option value="">지원경로</option>${ROUTES.map(r => opt(r, r === ROUTE_PARTNER ? ROUTE_PARTNER_LABEL : r, f.route)).join('')}</select>` : ''}
    ${can.broad() && emailCheckOn() ? `<select onchange="setFilter('emailchk',this.value)"><option value="">이메일 확인</option>${opt('no', '미확인 (개별·국내고교)', f.emailchk)}${opt('yes', '확인 완료', f.emailchk)}</select>` : ''}
    ${can.broad() ? `<select onchange="setFilter('agency',this.value)"><option value="">유학원</option><option value="__none__" ${f.agency === '__none__' ? 'selected' : ''}>유학원 경유 아님</option>${ags.map(x => opt(x.id, x.nm, f.agency)).join('')}</select>` : ''}
    ${can.broad() ? `<select onchange="setFilter('lang',this.value)"><option value="">한국어성적</option>${opt('need', `추가제출 필요 (마감 ${langDeadlineShort()})`, f.lang)}${opt('ok', '요건 충족', f.lang)}</select>` : ''}
    ${can.broad() ? `<select onchange="setFilter('schol',this.value)"><option value="">장학금</option><option value="__none__" ${f.schol === '__none__' ? 'selected' : ''}>장학금 없음</option>${schols.map(s => opt(s, s, f.schol)).join('')}</select>` : ''}
   </div>`;
}
function setFilter(k, v) { S.f[k] = v; S.f.page = 1; if (k === 'status') S.f.d2 = ''; if (k === 'status' || k === 'lang') renderDash(); else renderTable(); }
function cardFilter(st) { S.f.status = st; S.f.lang = ''; S.f.d2 = ''; S.f.page = 1; renderDash(); }
/* 한국어성적 추가제출 카드: 누르면 해당 학생만 보기 (다시 누르면 해제) */
function langCardHtml() {
  const n = S.apps.filter(a => langReq(a).need).length;
  return `<button class="stat ${S.f.lang === 'need' ? 'on' : ''}" style="--c:#dc2626" onclick="langCardFilter()" title="조선기계공학과 TOPIK 2급, 그 외 학과 TOPIK 3급 이상(또는 사회통합 ${LANG_KIIP_MIN}단계 이상) 성적표를 아직 내지 않은 학생">
      <div class="l"><i></i>한국어성적 추가제출</div><div class="n">${n}</div><div class="s">최종합격 전 제출 · 마감 ${langDeadlineShort()} <b>(${langDday()})</b></div></button>`;
}
function langCardFilter() { S.f.lang = S.f.lang === 'need' ? '' : 'need'; S.f.status = ''; S.f.page = 1; renderDash(); }
function resetFilters() {
  S.f = { q: '', status: '', kind: '', qual: '', nat: '', dept: '', schol: '', agency: '', lang: '', route: '', emailchk: '', d2: '', sortKey: S.role === 'dept' ? 'order' : 'receipt_no', sortDir: 1, page: 1, passIds: null };
  renderDash();
}
let searchTimer = null;
function onSearch(v) {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    S.f.q = v; S.f.page = 1; S.f.passIds = null;
    renderTable();
  }, 250);
}
function sortVal(a, k) {
  switch (k) {
    case 'dept': return deptName(a.department_id);
    case 'order': { const o = orderOf(a); return o == null ? '\uffff' + a.receipt_no : deptName(a.department_id) + '\u0001' + String(o).padStart(6, '0'); }
    case 'status': return STATUSES.indexOf(a.status);
    case 'topik': return (a.topik_level || 0) * 10 + (a.kiip_level != null ? a.kiip_level + 1 : 0);
    default: return a[k] == null ? '' : a[k];
  }
}
function sortBy(k) { if (S.f.sortKey === k) S.f.sortDir *= -1; else { S.f.sortKey = k; S.f.sortDir = 1; } renderTable(); }
function filteredApps() {
  const f = S.f, q = f.q.trim().toLowerCase();
  const list = S.apps.filter(a => {
    if (f.status && a.status !== f.status) return false;
    if (!f.status && CANCEL_STATUSES.includes(a.status)) return false;
    if (f.kind && a.admission_kind !== f.kind) return false;
    if (f.qual && a.qualification_code !== f.qual) return false;
    if (f.nat && a.nationality !== f.nat) return false;
    if (f.dept && String(a.department_id) !== String(f.dept)) return false;
    if (f.route && (a.route || '개별지원') !== f.route) return false;
    if (f.emailchk && (!emailCheckTarget(a) || (f.emailchk === 'yes') !== !!a.email_verified_at)) return false;
    if (f.d2 && d2View() && !d2Match(a, f.d2)) return false;
    if (f.agency) { if (f.agency === '__none__') { if (a.agency_id) return false; } else if (String(a.agency_id) !== String(f.agency)) return false; }
    if (f.lang) { const lr = langReq(a); if (!lr.scope || (f.lang === 'need') !== lr.need) return false; }
    if (f.schol) { if (f.schol === '__none__') { if (a.scholarship_type) return false; } else if (a.scholarship_type !== f.schol) return false; }
    if (q) {
      const hit = (a.name_ko || '').toLowerCase().includes(q) || (a.name_en || '').toLowerCase().includes(q) ||
        (a.receipt_no || '').toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  });
  const k = f.sortKey, d = f.sortDir;
  list.sort((x, y) => { const a = sortVal(x, k), b = sortVal(y, k); return (a < b ? -1 : a > b ? 1 : 0) * d; });
  return list;
}

/* ---------- 표 ---------- */
/* 면접평가표 제출 확인 (2026-12-03): 면접심사 중인 지원자는 학과 쪽·국제교류원 쪽 평가표가 모두 제출돼야
   최종합격/불합격으로 바꿀 수 있습니다. (면접불참으로 제출한 것도 제출로 봅니다) */
const RESULT_STATUSES = ['최종합격', '불합격'];
const evalSubmitted = (a, t) => !!(S.evals && S.evals[a.id + '|' + t] && S.evals[a.id + '|' + t].submitted);
function evalMissing(a) {
  if (a.status !== '면접심사') return [];
  return ['학과장', '원장'].filter(t => !evalSubmitted(a, t)).map(t => (t === '학과장' ? '학과' : '국제교류원'));
}
function statusOptions(a) {
  const cur = a.status;
  // '등록취소'는 등록완료된 지원자에게만 보입니다
  if (can.admin()) return { opts: STATUSES.filter(s => s !== '등록취소' || cur === '등록완료' || cur === '등록취소'), disabled: false, blocked: evalMissing(a).length ? RESULT_STATUSES : [] };
  if (S.role === 'staff') {
    if (cur === '불합격' || cur === '등록완료' || CANCEL_STATUSES.includes(cur)) return { opts: [cur], disabled: true };
    if (cur === '최종합격') return { opts: ['최종합격', '등록완료'], disabled: false };
    return { opts: ['서류심사', '보완요청', '면접심사'], disabled: false };
  }
  return { opts: [cur], disabled: true };
}
function statusCell(a) {
  if (!can.edit()) return `<span class="pill ${STATUS_CLS[a.status]}">${esc(a.status)}</span>`;
  const so = statusOptions(a);
  const blocked = so.blocked || [];
  const tip = blocked.length ? ` title="면접평가표 미제출(${esc(evalMissing(a).join('·'))}) — 제출 전에는 최종합격/불합격으로 바꿀 수 없습니다"` : '';
  return `<select class="st ${STATUS_CLS[a.status]}" ${so.disabled ? 'disabled' : ''}${tip} onchange="changeStatus('${a.id}',this)">${so.opts.map(s => blocked.includes(s)
    ? `<option value="${esc(s)}" disabled>${esc(s)} (평가표 미제출)</option>` : opt(s, s, a.status)).join('')}</select>`;
}
function rowHtml(a) {
  const full = hasFull(a);
  const ag = a.route === '유학원' || a.route === ROUTE_PARTNER || a.route === ROUTE_ALUMNI || a.route === ROUTE_DOMHS ? `<span class="badge ag">${esc(routeLabel(a).replace(' (', '('))}</span>` : (full ? `<span class="badge ag">개별지원</span>` : '');
  const d = S.deptMap[a.department_id] || {};
  const dp = docProgress(a);
  const dots = Array.from({ length: dp.need }, (_, i) => `<i class="${i < dp.got ? '' : 'no'}"></i>`).join('');
  const ord = orderOf(a);
  return `<tr class="${CANCEL_STATUSES.includes(a.status) ? 'cancelled' : ''}">
    <td>${S.role === 'dept' ? `<span class="ord ${ord == null ? 'none' : ''}">${ord == null ? '미지정' : ord + '번'}</span><div class="muted small">${esc(a.receipt_no)}</div>` : `<span class="rno">${esc(a.receipt_no)}</span>`}${typeof isSample === 'function' && isSample(a) ? ' <span class="pill s-cancel">샘플</span>' : ''}</td>
    <td><div class="who-cell">${avatarHtml(a)}<div>
      <div class="nm"><span class="nw">${esc(a.name_ko)}</span> <span class="muted small">${a.gender === '여' ? '여' : '남'}</span>${ag}</div>
      <div class="muted small">${esc(a.name_en)}</div>
      ${full && emailCheckOn() && emailCheckTarget(a) ? emailChipHtml(a) : ''}
      ${full && a.dorm_application ? `<div class="small" style="color:#0d9488;font-weight:700">기숙사: ${esc(dormRoom(a.dorm_room) ? dormRoom(a.dorm_room).ko : '신청 (객실 미정)')}${dormInText(a) ? `<div>${esc(dormInText(a))}</div>` : ''}</div>` : ''}</div></div></td>
    <td style="white-space:nowrap">${esc(a.nationality)}</td>
    <td><div class="nm nw">${esc(d.name_ko || '-')} <span class="badge kind ${a.admission_kind === '편입학' ? 'tr' : ''}">${esc(a.admission_kind === '편입학' ? '편입학' : '신입학')}</span></div>
      ${d.program_type ? `<div class="muted small">${esc(d.program_type === '전공심화' ? '전공심화과정' : d.program_type)}</div>` : ''}</td>
    ${S.role === 'dept' || d2View() ? '' : `<td><span class="ord ${ord == null ? 'none' : ''}">${ord == null ? '미지정' : ord + '번'}</span></td>`}
    <td style="white-space:nowrap">${langLabel(a) ? `<b>${esc(langLabel(a))}</b>` : '<span class="muted">-</span>'}${can.broad() && langReq(a).need ? `<div><span class="lang-need" title="${esc(langReq(a).reason)}">성적표 추가제출 (${langReq(a).min}급↑)</span></div>` : ''}</td>
    ${can.broad() ? `<td>${dp.need ? `<div class="dots">${dots}</div><div class="dc ${dp.got >= dp.need ? 'ok' : 'no'}">${dp.got}/${dp.need} 구비${dp.got >= dp.need ? '' : ' 미비'}</div>` : '<span class="muted">-</span>'}</td>` : ''}
    ${d2View() ? `<td>${d2CellHtml(a)}</td>` : ''}
    <td>${statusCell(a)}</td>
    <td class="muted small" style="white-space:nowrap">${fmtDate(a.created_at)}</td>
    <td><div class="acts">
      ${can.broad() ? `<button class="btn sm" onclick="openDetail('${a.id}','docs')">서류</button>` : ''}
      ${can.edit() ? `<button class="btn sm" onclick="openPrintMenu('${a.id}')">인쇄</button>` : ''}
      <button class="btn sm" onclick="openDetail('${a.id}')">상세</button></div></td></tr>`;
}
/* 이메일 확인 표시 (편집 권한이 있으면 눌러서 확인/취소) */
function emailChipHtml(a) {
  const ok = !!a.email_verified_at;
  const tip = ok ? `이메일 확인 ${fmtDateTime(a.email_verified_at)}` : '이메일 미확인';
  const body = `✉ ${ok ? '이메일 확인' : '이메일 미확인'}`;
  return can.edit()
    ? `<button type="button" class="mail-chk ${ok ? 'ok' : 'no'}" title="${esc(tip)} · 눌러서 ${ok ? '확인 취소' : '확인 처리'}" onclick="toggleEmailVerified('${a.id}')">${body}</button>`
    : `<span class="mail-chk ${ok ? 'ok' : 'no'}" title="${esc(tip)}">${body}</span>`;
}
async function toggleEmailVerified(id) {
  const a = S.apps.find(x => x.id === id);
  if (!a || !can.edit()) return;
  const on = !a.email_verified_at;
  if (!on && !confirm(`${a.name_ko} 지원자의 이메일 확인을 취소할까요?`)) return;
  const val = on ? new Date().toISOString() : null;
  const { error } = await sb.from('applicants').update({ email_verified_at: val }).eq('id', id);
  if (error) { toast(errMsg(error), 'err'); return; }
  a.email_verified_at = val;
  renderTable();
  toast(`${a.name_ko}: 이메일 ${on ? '확인 완료' : '확인 취소'}`);
}
/* ---------- D-2 비자 발급 확인 (2026-12-16) ----------
   등록완료자 중 D-2 발급이 필요한 학생: 예금잔고증명을 받은 뒤 표준입학허가서를 발급합니다.
   필요 여부는 '비자 종류'로 자동 판단하고(studyVisa: D-2·F-2·F-4·F-5·F-6 은 불필요), 직접 바꿀 수도 있습니다(d2_needed).
   발급 후 비자 종류를 D-2로 고쳐도 기록이 있으면 계속 대상자로 남습니다. */
const D2_COLS = ['d2_needed', 'd2_bank_at', 'd2_letter_at'];
const d2On = () => !!S.hasCol && D2_COLS.every(c => S.hasCol[c]);
const d2View = () => can.broad() && S.f.status === '등록완료';
function d2Info(a) {
  const v = String(a.visa_type || '').trim();
  const auto = !!(a.d2_bank_at || a.d2_letter_at) || !studyVisa(v);
  const need = a.d2_needed == null ? auto : !!a.d2_needed;
  const step = !need ? 'none' : a.d2_letter_at ? 'done' : a.d2_bank_at ? 'letter' : 'bank';
  return { v, auto, need, step, unknown: !v && a.d2_needed == null };
}
const D2_STEPS = [['need', 'D-2 발급 필요'], ['bank', '잔고증명 대기'], ['letter', '허가서 발급 대기'], ['done', '허가서 발급 완료'], ['unknown', '비자 미입력'], ['none', 'D-2 발급 불필요']];
const d2Match = (a, k) => { const i = d2Info(a); return k === 'need' ? i.need : k === 'unknown' ? i.unknown : i.step === k; };
function d2StripHtml() {
  if (!d2View()) return '';
  const regs = activeApps().filter(a => a.status === '등록완료');
  if (!regs.length) return '';
  const btns = D2_STEPS.map(([k, l]) => `<button type="button" class="d2-f ${k} ${S.f.d2 === k ? 'on' : ''}" aria-pressed="${S.f.d2 === k}" onclick="setFilter('d2','${S.f.d2 === k ? '' : k}')">${l} <b>${regs.filter(a => d2Match(a, k)).length}</b></button>`).join('');
  return `<div class="d2-strip">${btns}</div>${d2On() ? '' : '<div class="warn" style="margin-bottom:10px">D-2 확인 칸이 DB에 아직 없어 체크할 수 없습니다. sql/2026-12-16_D2비자_확인.sql 을 Supabase에서 한 번 실행한 뒤 새로고침하세요.</div>'}`;
}
function d2CellHtml(a) {
  if (a.status !== '등록완료') return '<span class="muted">-</span>';
  const i = d2Info(a), edit = can.edit() && d2On();
  const visa = i.unknown ? '<span class="d2-unk">비자 미입력 · 확인 필요</span>' : `<span class="muted small">현재 비자: ${esc(i.v || '없음')}</span>`;
  const sw = edit ? `<button type="button" class="d2-sw" onclick="setD2Need('${a.id}',${!i.need})">${i.need ? '불필요로 변경' : '필요로 변경'}</button>` : '';
  if (!i.need) return `<div class="d2-cell"><div><b class="muted">발급 불필요</b> ${sw}</div>${visa}</div>`;
  const ck = (col, label, locked) => `<label class="${a[col] ? 'ok' : ''} ${locked ? 'lock' : ''}" ${locked ? 'title="예금잔고증명을 먼저 받아야 합니다"' : ''}><input type="checkbox" ${a[col] ? 'checked' : ''} ${edit && !locked ? '' : 'disabled'} onchange="toggleD2('${a.id}','${col}',this)">${label}${a[col] ? ` <span class="small">${fmtDate(a[col])}</span>` : ''}</label>`;
  return `<div class="d2-cell"><div><b class="d2-need">D-2 발급 필요</b> ${sw}</div>${visa}
    ${ck('d2_bank_at', '예금잔고증명 받음', false)}${ck('d2_letter_at', '표준입학허가서 발급', !a.d2_bank_at && !a.d2_letter_at)}</div>`;
}
/* 저장: 권한 때문에 한 줄도 바뀌지 않으면 DB가 오류 없이 빈 결과를 주므로 그 경우도 실패로 봅니다 */
async function saveD2(a, patch, msg) {
  const { data, error } = await sb.from('applicants').update(patch).eq('id', a.id).select('id');
  if (error || !data || !data.length) toast(error ? errMsg(error) : '저장되지 않았습니다. 수정 권한을 확인하세요.', 'err');
  else { Object.assign(a, patch); toast(`${a.name_ko}: ${msg}`); }
  renderTable();
}
async function toggleD2(id, col, el) {
  const a = S.apps.find(x => x.id === id);
  if (!a || !can.edit()) return;
  const on = el.checked, label = col === 'd2_bank_at' ? '예금잔고증명 받음' : '표준입학허가서 발급';
  if (!on && col === 'd2_bank_at' && a.d2_letter_at) { el.checked = true; toast('표준입학허가서 발급 체크를 먼저 취소하세요.', 'err'); return; }
  if (!on && !confirm(`${a.name_ko} 학생의 '${label}' 체크를 취소할까요?`)) { el.checked = true; return; }
  el.disabled = true;
  await saveD2(a, { [col]: on ? new Date().toISOString() : null }, `${label} ${on ? '확인' : '취소'}`);
}
async function setD2Need(id, need) {
  const a = S.apps.find(x => x.id === id);
  if (!a || !can.edit()) return;
  if (!need && (a.d2_bank_at || a.d2_letter_at) && !confirm(`${a.name_ko} 학생은 이미 체크한 기록이 있습니다.\nD-2 발급 불필요로 바꿀까요? (체크 기록은 남습니다)`)) return;
  await saveD2(a, { d2_needed: need === d2Info(a).auto ? null : need }, `D-2 발급 ${need ? '필요' : '불필요'}로 변경`);
}
function renderTable() {
  const list = filteredApps();
  const th = (k, label) => `<th class="s" onclick="sortBy('${k}')">${label}${S.f.sortKey === k ? (S.f.sortDir > 0 ? ' ▲' : ' ▼') : ' ↕'}</th>`;
  const deptView = S.role === 'dept';
  $('#d2Strip').innerHTML = d2StripHtml();
  $('#thead').innerHTML = `<tr>${deptView ? th('order', '면접 순서') : th('receipt_no', '접수번호')}${th('name_ko', '지원자 성명')}${th('nationality', '국적')}${th('dept', '지원 학과 / 과정')}${deptView || d2View() ? '' : th('order', '면접 순서')}${th('topik', '어학 능력')}${can.broad() ? '<th>서류 구비</th>' : ''}${d2View() ? '<th>D-2 비자 발급</th>' : ''}${th('status', '심사 진행상태')}${th('created_at', '지원일자')}<th class="right">관리</th></tr>`;
  const shown = list.slice(0, S.f.page * PAGE_SIZE);
  $('#tbody').innerHTML = shown.map(rowHtml).join('') || `<tr><td colspan="11" class="muted" style="text-align:center;padding:28px">조건에 맞는 지원자가 없습니다.</td></tr>`;
  const nc = CANCEL_STATUSES.map(s => [s, cnt(s)]).filter(x => x[1]).map(([s, n]) => `${s} ${n}명`).join(' · ');
  $('#resultCount').innerHTML = `조회 결과: <b>${list.length}</b>명 / 전체 <b>${activeApps().length}</b>명${nc ? ` <span class="small">(${nc} 별도)</span>` : ''}`;
  $('#more').innerHTML = list.length > shown.length ? `<button class="btn" onclick="S.f.page++;renderTable()">더 보기 (${shown.length}/${list.length})</button>` : '';
}

/* ---------- 상태 변경 ---------- */
async function changeStatus(id, el) {
  const a = S.apps.find(x => x.id === id);
  const to = el.value, from = a.status;
  if (to === from) return;
  if (to === '접수취소') { el.value = from; cancelApplication(id); return; }
  if (to === '등록취소') { el.value = from; cancelRegistration(id); return; }
  if (RESULT_STATUSES.includes(to) && evalMissing(a).length) {
    alert(`${a.name_ko} 지원자는 면접평가표가 아직 제출되지 않았습니다 (미제출: ${evalMissing(a).join('·')}).\n학과 쪽·국제교류원 쪽 평가표가 모두 제출된 뒤에 '${to}'(으)로 바꿀 수 있습니다.`);
    el.value = from; return;
  }
  if (to === '최종합격' && langReq(a).need && !confirm(`⚠ ${a.name_ko} 지원자는 한국어능력 요건을 아직 채우지 못했습니다.\n${langReq(a).reason}\n\n조선기계공학과 TOPIK 2급, 그 외 학과 TOPIK 3급 이상(또는 사회통합 ${LANG_KIIP_MIN}단계 이상) 성적표를 제출해야 최종합격입니다.\n그래도 최종합격 처리할까요?`)) { el.value = from; return; }
  if (to === '최종합격' && typeof deptFailed === 'function' && deptFailed(a) && !confirm(`⚠ ${a.name_ko} 지원자는 학과 면접 판정이 '불합격'입니다.\n학과 쪽이 불합격이면 국제교류원 판정과 상관없이 최종 불합격입니다.\n\n그래도 최종합격 처리할까요?`)) { el.value = from; return; }
  if ((to === '최종합격' || to === '불합격') && !confirm(`${a.name_ko} 지원자를 '${to}' 처리합니다. 계속할까요?`)) { el.value = from; return; }
  el.disabled = true;
  const { error } = await sb.from('applicants').update({ status: to }).eq('id', id);
  if (error) { toast(errMsg(error), 'err'); el.value = from; el.disabled = false; return; }
  a.status = to;
  await syncScholarships();
  try { await loadTermData(); } catch (e) { toast(errMsg(e), 'err'); }
  const y = window.scrollY;
  renderShell();
  window.scrollTo(0, y);
  toast(`${a.name_ko}: ${to} 처리되었습니다.`);
}

/* ---------- 합격자 현황 (2026-12-04) ----------
   최종합격 + 등록완료를 합격자로 보고, 학과 × 국적 인원표와 학과별 명단(성명·국적·장학금·등록 여부)을 보여 줍니다.
   학과장은 원래 보이는 소속 학과 지원자만 나옵니다. */
const PASS_STATUSES = ['최종합격', '등록완료'];
const passApps = () => S.apps.filter(a => PASS_STATUSES.includes(a.status) && !(typeof isSample === 'function' && isSample(a)));
const passNat = a => a.nationality || '미상';
const passSchol = a => a.scholarship_type ? `${a.scholarship_type}${a.scholarship_pct ? ` ${Number(a.scholarship_pct)}%` : ''}` : '없음';
const passReg = a => (a.status === '등록완료' ? '등록완료' : '미등록');
function passData() {
  const list = passApps();
  const natN = {}; list.forEach(a => { natN[passNat(a)] = (natN[passNat(a)] || 0) + 1; });
  const nats = Object.keys(natN).sort((x, y) => natN[y] - natN[x] || x.localeCompare(y, 'ko'));
  const byDept = {}; list.forEach(a => { (byDept[a.department_id] = byDept[a.department_id] || []).push(a); });
  const depts = Object.keys(byDept).map(id => ({ id, nm: deptName(Number(id)) || deptName(id), apps: byDept[id] }))
    .sort((x, y) => y.apps.length - x.apps.length || x.nm.localeCompare(y.nm, 'ko'));
  depts.forEach(d => d.apps.sort((x, y) => passNat(x).localeCompare(passNat(y), 'ko') || String(x.name_ko).localeCompare(String(y.name_ko), 'ko')));
  return { list, nats, natN, depts };
}
function passTablesHtml(D, forPrint) {
  const regN = l => l.filter(a => a.status === '등록완료').length;
  const th = 'style="text-align:center"';
  const matrix = `<table class="${forPrint ? 'pm-t' : 'tbl'} pm-mx" style="min-width:0;width:auto"><thead><tr><th>학과</th>${D.nats.map(n => `<th ${th}>${esc(n)}</th>`).join('')}<th ${th}>합계</th><th ${th}>등록</th></tr></thead>
    <tbody>${D.depts.map(d => `<tr><td>${esc(d.nm)}</td>${D.nats.map(n => { const l = d.apps.filter(a => passNat(a) === n);
      return `<td ${th} ${l.length && !forPrint ? `title="${esc(l.map(a => a.name_ko).join(', '))}"` : ''}>${l.length || (forPrint ? '' : '<span class="muted">-</span>')}</td>`; }).join('')}
      <td ${th}><b>${d.apps.length}</b></td><td ${th}>${regN(d.apps)}</td></tr>`).join('')}
     <tr style="font-weight:700"><td>합계</td>${D.nats.map(n => `<td ${th}>${D.natN[n]}</td>`).join('')}<td ${th}>${D.list.length}</td><td ${th}>${regN(D.list)}</td></tr></tbody></table>`;
  const roster = D.depts.map(d => `<h4 style="margin:14px 0 6px">${esc(d.nm)} <span class="muted small">${d.apps.length}명 · 등록 ${regN(d.apps)}명</span></h4>
    <table class="${forPrint ? 'pm-t' : 'tbl'}" style="min-width:0;width:100%"><thead><tr><th style="width:36px">NO</th><th>학과</th><th>성명</th><th>국적</th><th>장학금</th><th>등록 여부</th></tr></thead>
    <tbody>${d.apps.map((a, i) => `<tr><td>${i + 1}</td><td>${esc(d.nm)}</td><td>${esc(a.name_ko)}${a.name_en ? ` <span class="muted small">${esc(a.name_en)}</span>` : ''}</td><td>${esc(passNat(a))}</td><td>${esc(passSchol(a))}</td>
      <td>${a.status === '등록완료' ? '<b style="color:var(--ok,#059669)">등록완료</b>' : '미등록'}</td></tr>`).join('')}</tbody></table>`).join('');
  return { matrix, roster };
}
function openPassMatrix() {
  const D = passData();
  if (!D.list.length) { toast('아직 합격자(최종합격·등록완료)가 없습니다.', 'err'); return; }
  const T = passTablesHtml(D, false);
  openModal(`${mHead('합격자 현황', `${esc(S.term.name)} · 최종합격 + 등록완료 ${D.list.length}명${S.role === 'dept' ? ' · ' + esc(scopeLabel()) : ''}`)}
   <div class="m-body">
    <h3 style="margin:0 0 6px">학과 × 국적 <small class="muted">숫자에 마우스를 올리면 이름이 보입니다</small></h3>
    <div class="tbl-wrap">${T.matrix}</div>
    <h3 style="margin:18px 0 0">학과별 명단</h3>${T.roster}</div>
   <div class="m-foot"><button class="btn" onclick="closeModal(this.closest('.backdrop'))">닫기</button>
    <button class="btn" onclick="exportPassCsv()">엑셀(CSV) 내려받기</button>${can.broad() ? '<button class="btn ok" onclick="exportPassTuition()">등록금·수납 명단(엑셀)</button>' : ''}<button class="btn pri" onclick="printPassList()">인쇄</button></div>`, { wide: true });
}
function printPassList() {
  const D = passData(), T = passTablesHtml(D, true);
  const css = `<style>.pm-doc{padding:14mm 12mm;font-family:"Pretendard","Noto Sans KR","Malgun Gothic",sans-serif;color:#111;font-size:10pt}
    .pm-doc h2{text-align:center;margin:0 0 2mm}.pm-doc .sub{text-align:center;color:#555;margin-bottom:6mm}.pm-doc h3{margin:6mm 0 2mm}
    .pm-t{border-collapse:collapse;margin-bottom:2mm}.pm-t th,.pm-t td{border:1px solid #999;padding:1.4mm 2.4mm;font-size:9.5pt}.pm-t th{background:#f1f5f9}
    .pm-doc .muted{color:#666}.pm-doc .small{font-size:8.5pt}.pm-doc tr{page-break-inside:avoid}</style>`;
  printHtml(`${css}<div class="pm-doc"><h2>외국인 특별전형 합격자 현황</h2><div class="sub">${esc(S.term.name)} · 최종합격 + 등록완료 ${D.list.length}명 · ${todayYMD()} 기준</div>
    <h3>학과 × 국적</h3>${T.matrix}<h3>학과별 명단</h3>${T.roster}</div>`, { mark: false });
  if (typeof logAccess === 'function') logAccess('합격자 현황 인쇄', D.list.map(a => a.id), `${D.list.length}명`);
}
function exportPassCsv() {
  const D = passData();
  const cell = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"' : s; };
  const rows = [[typeof privMarkText === 'function' ? privMarkText() : '개인정보 포함 · 외부 반출 금지'], [], ['[학과 × 국적]'], ['학과', ...D.nats, '합계', '등록']];
  D.depts.forEach(d => rows.push([d.nm, ...D.nats.map(n => d.apps.filter(a => passNat(a) === n).length || ''), d.apps.length, d.apps.filter(a => a.status === '등록완료').length]));
  rows.push(['합계', ...D.nats.map(n => D.natN[n]), D.list.length, D.list.filter(a => a.status === '등록완료').length], [], ['[합격자 명단]'],
    ['NO', '학과', '성명', '영문성명', '국적', '장학금', '감면액', '등록 여부']);
  let no = 0;
  D.depts.forEach(d => d.apps.forEach(a => rows.push([++no, d.nm, a.name_ko, a.name_en, passNat(a), passSchol(a), a.scholarship_amount || '', passReg(a)])));
  const csv = '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n');
  if (typeof logAccess === 'function') logAccess('합격자 현황 내려받기', D.list.map(a => a.id), `${D.list.length}명`);
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const l = document.createElement('a'); l.href = url; l.download = `합격자현황_${S.term.name}_${todayYMD()}.csv`; l.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast(`합격자 ${D.list.length}명을 내보냈습니다. 개인정보가 들어 있으니 안전하게 보관하세요.`);
}

/* 합격자 등록금·수납 명단 (2026-12-24)
   (12-28) 예금잔고증명 제출·표준입학허가서 발급 추가.
   한글·영문 성명, 국적, 입학구분, 학과, TOPIK 급수, 등록금, 장학금, 납부할 금액, 입금일자, 수납금액, 추가수납금액, 반환예정금액.
   추가수납/반환은 등록금고지서의 '납부할 금액'(등록금 − 장학금)과 수납금액의 차이 (안내 메일과 같은 기준).
   입금일자와 수납금액이 모두 없으면 미입금으로 보고 차액을 비웁니다. 학과장은 볼 수 없음 */
function exportPassTuition() {
  if (!can.broad()) { toast('이 작업을 할 권한이 없습니다.', 'err'); return; }
  if (!window.XLSX) { toast('엑셀 라이브러리를 불러오지 못했습니다.', 'err'); return; }
  const D = passData();
  if (!D.list.length) { toast('아직 합격자(최종합격·등록완료)가 없습니다.', 'err'); return; }
  const amt = v => (v == null || v === '' ? null : Number(v));
  /* D-2 비자: 발급이 필요 없는 학생은 '해당없음', 필요하면 받은·발급한 날짜 또는 '미제출'·'미발급' */
  const d2Cells = a => { const need = typeof d2Info === 'function' ? d2Info(a).need : true;
    return need ? [a.d2_bank_at ? `제출 ${fmtDate(a.d2_bank_at)}` : '미제출', a.d2_letter_at ? `발급 ${fmtDate(a.d2_letter_at)}` : '미발급'] : ['해당없음', '해당없음']; };
  const head = ['NO', '한글성명', '영문성명', '국적', '입학구분', '지원학과', 'TOPIK', '등록금', '장학금', '장학금 종류', '납부할 금액', '입금일자', '수납금액', '추가수납금액', '반환예정금액', '등록 여부', '예금잔고증명', '표준입학허가서', '비고'];
  const rows = []; let none = 0, unpaid = 0;
  /* 순서: ① 신입학 → 편입학 (전공심화과정 학과는 맨 마지막) ② 지원학과(학과 정렬 순서 = 모집요강 순서) ③ 국적 ④ 영문성명 */
  const deptIdx = Object.fromEntries(S.depts.map((x, i) => [String(x.id), i]));
  const deptOf = a => S.deptMap[a.department_id] || null;
  const grp = a => { const x = deptOf(a); return x && x.program_type === '전공심화' ? 2 : a.admission_kind === '편입학' ? 1 : 0; };
  const sorted = D.list.slice().sort((x, y) => grp(x) - grp(y)
    || (deptIdx[String(x.department_id)] ?? 999) - (deptIdx[String(y.department_id)] ?? 999)
    || passNat(x).localeCompare(passNat(y), 'ko')
    || String(x.name_en || '').localeCompare(String(y.name_en || ''), 'en', { sensitivity: 'base' })
    || String(x.name_ko || '').localeCompare(String(y.name_ko || ''), 'ko'));
  sorted.forEach(a => { const d = { nm: deptName(a.department_id) };
    const p = S.payments[a.id];
    const due = p ? amt(p.payable_amount) : null;
    const paidOn = !!(p && (p.paid_at || Number(p.paid_amount) > 0));
    const paid = paidOn ? amt(p.paid_amount) : null;
    const diff = paid != null && due != null ? paid - due : null;
    if (!p) none++; else if (!paidOn) unpaid++;
    rows.push([rows.length + 1, a.name_ko, a.name_en || '', passNat(a), a.admission_kind || '', d.nm, a.topik_level ? `${a.topik_level}급` : '없음',
      p ? amt(p.tuition_amount) : null, p ? amt(p.scholarship_amount) || 0 : null, a.scholarship_type || '없음', due,
      paidOn && p.paid_at ? fmtDate(p.paid_at) : '', paid, diff != null && diff < 0 ? -diff : (diff != null ? 0 : null), diff != null && diff > 0 ? diff : (diff != null ? 0 : null),
      passReg(a), ...d2Cells(a), !p ? '고지 금액 없음' : !paidOn ? '미입금' : (paidOn && !p.paid_at ? '입금일자 없음' : '')]);
  });
  const first = 4, last = first + rows.length - 1; // 1행 표시 문구, 3행 제목, 4행부터 명단
  const money = { H: 7, I: 8, K: 10, M: 12, N: 13, O: 14 };
  const total = ['합계', `${rows.length}명`, '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''];
  Object.entries(money).forEach(([c, i]) => { total[i] = { t: 'n', f: `SUM(${c}${first}:${c}${last})`, v: rows.reduce((t, r) => t + (r[i] || 0), 0) }; });
  const mark = typeof privMarkText === 'function' ? privMarkText() : '개인정보 포함 · 외부 반출 금지';
  const ws = XLSX.utils.aoa_to_sheet([[mark], [], head, ...rows, total]);
  for (let r = first; r <= last + 1; r++) Object.keys(money).forEach(c => { const x = ws[c + r]; if (x && x.t === 'n') x.z = '#,##0'; });
  ws['!cols'] = [5, 14, 26, 12, 9, 20, 8, 12, 12, 18, 13, 12, 12, 13, 13, 10, 16, 16, 14].map(wch => ({ wch }));
  ws['!autofilter'] = { ref: `A3:S${last}` };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '합격자 등록금 수납 명단');
  XLSX.writeFile(wb, `합격자_등록금수납명단_${S.term.name}_${todayYMD()}.xlsx`);
  if (typeof logAccess === 'function') logAccess('합격자 등록금 명단 내려받기', D.list.map(a => a.id), `${rows.length}명`);
  toast(`합격자 ${rows.length}명을 내보냈습니다.${none ? ` 고지 금액 없음 ${none}명.` : ''}${unpaid ? ` 미입금 ${unpaid}명.` : ''} 개인정보가 들어 있으니 안전하게 보관하세요.`);
}

/* ---------- CSV ---------- */
function exportCsv() {
  const list = filteredApps();
  const head = ['접수번호', '한글성명', '영문성명', '성별', '생년월일', '국적', '입학구분', '지원학과', '전형', '지원경로', 'TOPIK', '사회통합프로그램', '한국어 요건', '이메일 확인', '심사상태', '장학금', '장학금액', '지원일자'].concat(d2View() ? ['비자 종류', 'D-2 발급', '예금잔고증명', '표준입학허가서'] : []);
  const cell = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"' : s; };
  const rows = list.map(a => [a.receipt_no, a.name_ko, a.name_en, a.gender, a.birth_date, a.nationality, a.admission_kind, deptName(a.department_id), qualName(a.qualification_code), routeLabel(a), a.topik_level, a.kiip_level != null ? a.kiip_level + '단계' : '', langReq(a).scope ? (langReq(a).need ? `추가제출 필요(${langReq(a).min}급↑)` : '충족') : '', emailCheckTarget(a) ? (a.email_verified_at ? '확인 ' + fmtDate(a.email_verified_at) : '미확인') : '', a.status, a.scholarship_type, a.scholarship_amount, fmtDate(a.created_at)].concat(d2View() ? [a.visa_type, d2Info(a).need ? '필요' : '불필요', a.d2_bank_at ? '받음 ' + fmtDate(a.d2_bank_at) : '', a.d2_letter_at ? '발급 ' + fmtDate(a.d2_letter_at) : ''] : []));
  const csv = '﻿' + [[typeof privMarkText === 'function' ? privMarkText() : '개인정보 포함 · 외부 반출 금지'], head].concat(rows).map(r => r.map(cell).join(',')).join('\r\n');
  if (typeof logAccess === 'function') logAccess('엑셀(CSV) 내려받기', list.map(a => a.id), `${list.length}명`);
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const l = document.createElement('a'); l.href = url; l.download = `지원자목록_${S.term.name}_${todayYMD()}.csv`; l.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast(`${list.length}명을 내보냈습니다. 개인정보가 들어 있으니 안전하게 보관하세요.`);
}


/* ---------- 서류 보완 현황 ----------
   '보완요청' 학생과, 면접으로 넘겼지만 필수 서류가 아직 미비한 학생을 따로 모아 보여 줍니다.
   미비 여부는 제출서류 체크리스트(받음 체크) 기준입니다. */
function fixTargets() {
  if (!can.broad()) return [];
  if ((CONFIG.HIDE_FIX_PANEL_EMP || []).map(String).includes(String(S.profile?.emp_no ?? '').trim())) return [];
  return S.apps.filter(a => !CANCEL_STATUSES.includes(a.status) && !(typeof isSample === 'function' && isSample(a)))
    .map(a => ({ a, miss: missingDocs(a) }))
    .filter(x => x.a.status === '보완요청' || (x.a.status === '면접심사' && x.miss.length))
    .sort((x, y) => (x.a.status === '보완요청' ? 0 : 1) - (y.a.status === '보완요청' ? 0 : 1) || String(x.a.receipt_no).localeCompare(String(y.a.receipt_no)));
}
function fixPanelHtml() {
  const list = fixTargets(); if (!list.length) return '';
  const req = list.filter(x => x.a.status === '보완요청'), intv = list.length - req.length;
  const canGo = a => can.edit() && statusOptions(a).opts.includes('면접심사') && !statusOptions(a).disabled;
  const goable = req.filter(x => canGo(x.a));
  const open = S.fixOpen !== false;
  return `<section class="panel fix-panel">
    <div class="fix-head" onclick="S.fixOpen=${open ? 'false' : 'true'};renderDash()"><b>📎 서류 보완 현황</b>
      <span class="pill s-fix">보완요청 ${req.length}명</span>${intv ? ` <span class="pill s-intv">면접 진행 중 · 서류 미비 ${intv}명</span>` : ''}
      <span class="sp"></span>${open && goable.length > 1 ? `<button class="btn sm pri" onclick="event.stopPropagation();goInterview(${esc(JSON.stringify(goable.map(x => x.a.id)))})">보완요청 ${goable.length}명 모두 면접 진행</button>` : ''}
      <span class="muted small">${open ? '접기 ▲' : '펼치기 ▼'}</span></div>
    ${open ? `<div class="tbl-wrap" style="margin-top:10px"><table class="tbl"><thead><tr><th>접수번호</th><th>성명</th><th>학과</th><th>상태</th><th>미비 서류 (제출서류 체크리스트 기준)</th><th></th></tr></thead><tbody>
    ${list.map(({ a, miss }) => `<tr><td><span class="rno">${esc(a.receipt_no)}</span></td><td><b>${esc(a.name_ko)}</b> <span class="muted small">${esc(a.name_en || '')}</span></td>
      <td class="nw">${esc(deptName(a.department_id))}</td>
      <td><span class="pill ${STATUS_CLS[a.status]}">${a.status === '면접심사' ? '면접 진행 중' : esc(a.status)}</span></td>
      <td>${miss.length ? `<span class="dc no">${miss.length}건</span> <span class="small">${miss.map(esc).join(', ')}</span>` : '<span class="dc ok">필수 서류 모두 받음</span>'}${a.memo ? `<div class="muted small">메모: ${esc(a.memo)}</div>` : ''}</td>
      <td class="nw"><button class="btn sm" onclick="openDetail('${a.id}','docs')">서류</button>
        ${a.status === '보완요청' && canGo(a) ? ` <button class="btn sm pri" onclick="goInterview(['${a.id}'])">면접 진행 →</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="muted small" style="margin-top:6px">면접 진행으로 넘겨도 미비 서류가 남아 있으면 이 표와 면접 평가 카드에 계속 표시됩니다. 서류를 받으면 [서류]에서 ‘받음’을 체크하세요.</div>` : ''}
  </section>`;
}
/* 보완요청 → 면접심사 (면접 진행) */
async function goInterview(ids) {
  const list = ids.map(id => S.apps.find(x => x.id === id)).filter(a => a && a.status === '보완요청');
  if (!list.length) return;
  const miss = list.filter(a => missingDocs(a).length);
  if (!confirm(`${list.length === 1 ? list[0].name_ko + ' 지원자를' : list.length + '명을'} 면접 진행(면접심사)으로 바꿉니다.${miss.length ? `\n\n미비 서류가 남은 ${miss.length}명은 ‘서류 미비’ 표시가 계속 남습니다.` : ''}\n계속할까요?`)) return;
  setBusy(true);
  let n = 0, err = '';
  for (const a of list) {
    const { error } = await sb.from('applicants').update({ status: '면접심사' }).eq('id', a.id);
    if (error) { err = `${a.name_ko}: ${errMsg(error)}`; break; }
    a.status = '면접심사'; n++;
  }
  try { await syncScholarships(); await loadTermData(); } catch (e) { toast(errMsg(e), 'err'); }
  setBusy(false);
  const y = window.scrollY; renderShell(); window.scrollTo(0, y);
  toast(err ? `${err}${n ? ` (${n}명은 면접 진행으로 변경됨)` : ''}` : `${n}명을 면접 진행으로 변경했습니다. 면접 순서를 지정해 주세요.`, err ? 'err' : 'ok');
}

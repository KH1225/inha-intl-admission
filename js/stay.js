'use strict';
/* ===== 입국·기숙사 입실 조사 (2026-12-31) =====
   등록완료자 중 국외 체류자의 입국일자·항공편, 기숙사 신청자의 입실일자를 한 화면에서 입력합니다.
   선입사 비용은 저장하지 않고 객실 유형과 입실일자로 그때그때 계산합니다 (요금·날짜는 js/config.js). */
const STAY_COLS = ['abroad', 'arrival_date', 'arrival_flight', 'dorm_in_date'];
const stayOn = () => !!S.hasCol && STAY_COLS.every(c => S.hasCol[c]) && !!S.hasCol.dorm_room;
const stayDb = () => !!(S.hasCol && S.hasCol.dorm_in_date);
const STAY_DAY = 86400000;
const stayMs = ymd => Date.parse(ymd + 'T00:00:00Z');
const stayMd = ymd => { const [, m, d] = ymd.split('-'); return `${+m}월 ${+d}일`; };
const stayMdEn = ymd => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(new Date(stayMs(ymd)));

/* 이 학기의 입사 기간. 같은 학년도라도 입학일이 정규 입사일에서 60일 넘게 떨어진 학기(후기)에는 쓰지 않습니다 */
function dormPeriod() {
  const t = S.term; if (!t) return null;
  return DORM_IN_PERIODS.find(p => Number(t.year) === p.year
    && (!t.entry_date || Math.abs(stayMs(String(t.entry_date).slice(0, 10)) - stayMs(p.regular)) <= 60 * STAY_DAY)) || null;
}
/* 선입사 비용: { days, rate, amt } — 정규 입사일 이후이거나 날짜가 없으면 days 0, 객실 미정이면 rate 0 */
function dormEarly(roomKey, inDate) {
  const p = dormPeriod();
  const days = p && inDate && inDate < p.regular ? Math.round((stayMs(p.regular) - stayMs(inDate)) / STAY_DAY) : 0;
  const rate = roomKey && dormRoom(roomKey) ? DORM_EARLY_RATES[roomKey.split('-')[1]] || 0 : 0;
  return { days, rate, amt: days * rate };
}
const dormEarlyOf = a => dormEarly(a.dorm_application ? a.dorm_room : '', a.dorm_application ? a.dorm_in_date : '');
/* 입실일자 확인: 문제가 있으면 안내 문구, 없으면 '' */
function dormInBad(d) {
  const p = dormPeriod();
  return p && d && d < p.early ? `입실은 ${stayMd(p.early)}부터 가능합니다` : '';
}

/* 국외 체류 여부: 직접 고른 값이 있으면 그 값, 없으면 표준입학허가서 발급 대상(D-2 발급 필요)을 모두 국외 체류로 봅니다.
   이미 입력한 입국 정보가 있으면 대상에서 빠져도 국외로 남겨 입력값이 가려지지 않게 합니다 */
const abroadAuto = a => d2Info(a).need || !!(a.arrival_date || a.arrival_flight);
const isAbroad = a => (a.abroad == null ? abroadAuto(a) : !!a.abroad);
const stayApps = () => activeApps().filter(a => a.status === '등록완료')
  .sort((x, y) => String(x.receipt_no).localeCompare(String(y.receipt_no)));

/* 목록·상세에 보여 줄 입실 문구 */
function dormInText(a) {
  if (!a.dorm_application || !a.dorm_in_date) return '';
  const e = dormEarlyOf(a);
  return `입실 ${a.dorm_in_date}${e.days ? ` · 선입사 ${e.days}일${e.amt ? ' ' + won(e.amt) : ' (객실 미정)'}` : ''}`;
}

/* ---------- 입력 화면 ---------- */
let stayFilter = 'all';
const STAY_FILTERS = [['all', '전체'], ['abroad', '국외 체류'], ['dorm', '기숙사 신청'], ['early', '선입사'], ['miss', '입력 필요']];

function openStay(id) {
  if (!can.broad()) { toast('이 작업을 할 권한이 없습니다.', 'err'); return; }
  const list = id ? stayApps().filter(a => a.id === id) : stayApps();
  if (!list.length) { toast('등록완료된 학생이 없습니다.', 'err'); return; }
  stayFilter = 'all';
  const p = dormPeriod(), edit = can.edit() && stayOn(), dis = edit ? '' : 'disabled';
  const rows = list.map(a => {
    const auto = abroadAuto(a);
    return `<tr class="stay-r" data-id="${esc(a.id)}">
      <td class="nw"><b>${esc(a.name_ko)}</b> <span class="muted small">${esc(a.receipt_no)}</span><div class="muted small">${esc(a.name_en)}</div><div class="muted small">${esc(a.nationality)} · ${esc(deptName(a.department_id))}</div></td>
      <td><select class="st-ab" ${dis} aria-label="${esc(a.name_ko)} 체류지"><option value="">자동 (${auto ? '국외' : '국내'})</option><option value="1" ${a.abroad === true ? 'selected' : ''}>국외 체류</option><option value="0" ${a.abroad === false ? 'selected' : ''}>국내 체류</option></select>
        <div class="muted small">비자: ${esc(a.visa_type || '미입력')}</div><div class="muted small">허가서 ${d2Info(a).need ? '발급 대상' : '대상 아님'}</div></td>
      <td><input class="st-ad" type="date" ${dis} value="${esc(a.arrival_date || '')}" aria-label="${esc(a.name_ko)} 입국일자"></td>
      <td><input class="st-fl" maxlength="40" ${dis} value="${esc(a.arrival_flight || '')}" placeholder="예: KE902" aria-label="${esc(a.name_ko)} 항공편"></td>
      <td><select class="st-rm" ${dis} aria-label="${esc(a.name_ko)} 기숙사"><option value="no">미신청</option><option value="" ${a.dorm_application && !dormRoom(a.dorm_room) ? 'selected' : ''}>신청 · 객실 미정</option>${DORM_FEES.map(d => `<option value="${d.k}" ${a.dorm_application && a.dorm_room === d.k ? 'selected' : ''}>${esc(d.ko.replace(/ \(.*\)$/, ''))}</option>`).join('')}</select></td>
      <td><input class="st-in" type="date" ${dis} ${p ? `min="${p.early}"` : ''} value="${esc(a.dorm_in_date || '')}" aria-label="${esc(a.name_ko)} 입실일자"></td>
      <td class="nw st-fee"></td></tr>`;
  }).join('');
  const rate = k => `${k === '2A' ? '2인실 A' : k === '2B' ? '2인실 B' : k + '인실'} ${won(DORM_EARLY_RATES[k])}`;
  const bd = openModal(`${mHead('입국 · 기숙사 입실 조사', `${esc(S.term.name)} · 등록완료 ${list.length}명`)}
   <div class="m-body">
    ${stayOn() ? '' : '<div class="warn">입력 칸이 DB에 아직 없어 저장할 수 없습니다. sql/2026-12-31_입국_기숙사입실.sql 을 Supabase에서 한 번 실행한 뒤 새로고침하세요.</div>'}
    <div class="notice small" style="margin:0">${p ? `정규 입사일 <b>${stayMd(p.regular)}</b> · 선입사 <b>${stayMd(p.early)}</b>부터 가능 (정규 입사일까지 하루마다 비용 발생)<br>1일 숙박비: ${['2A', '2B', '3', '4'].map(rate).join(' · ')}`
      : '이 학기의 기숙사 입사일이 정해지지 않아 선입사 비용을 계산하지 않습니다. (js/config.js 의 DORM_IN_PERIODS)'}</div>
    <div>${id ? '' : '<div class="d2-strip" id="stayStrip"></div>'}
    <div class="tbl-wrap" style="max-height:56vh;overflow:auto"><table class="tbl stay-t"><thead><tr><th>학생</th><th>체류지</th><th>입국일자</th><th>항공편</th><th>기숙사 기간 · 룸타입</th><th>입실일자</th><th>기숙사 비용</th></tr></thead><tbody>${rows}</tbody></table></div></div>
    <div id="stay-err" class="err-box hide" style="white-space:pre-wrap"></div></div>
   <div class="m-foot"><span class="muted small" id="stay-cnt" style="margin-right:auto"></span>
    <button class="btn" onclick="stayClose()">닫기</button>
    ${id ? '' : '<button class="btn ok" onclick="exportDorm()">기숙사 신청자 엑셀 내려받기</button>'}
    ${can.edit() ? `<button class="btn pri" id="stay-save" onclick="saveStay()" ${dis}>저장</button>` : ''}</div>`, { wide: true, sticky: true });
  bd.firstElementChild.classList.add('mail');
  bd.querySelector('.x').setAttribute('onclick', 'stayClose()');
  bd.querySelector('tbody').addEventListener('input', () => { $('#stay-err').classList.add('hide'); stayRefresh(); });
  stayRefresh();
}
/* 화면의 한 줄 → 저장할 값. 국내 체류면 입국 정보, 기숙사 미신청이면 객실·입실일자를 비웁니다 */
function stayRead(tr) {
  const a = S.apps.find(x => String(x.id) === tr.dataset.id), q = c => tr.querySelector(c).value.trim();
  const ab = q('.st-ab'), rm = q('.st-rm');
  const v = { abroad: ab === '' ? null : ab === '1', arrival_date: q('.st-ad') || null, arrival_flight: q('.st-fl').toUpperCase() || null,
    dorm_application: rm !== 'no', dorm_room: rm === 'no' ? null : rm || null, dorm_in_date: rm === 'no' ? null : q('.st-in') || null };
  if (v.abroad === false) { v.arrival_date = null; v.arrival_flight = null; }
  const n = { ...a, ...v }, patch = {};
  Object.keys(v).forEach(k => { const old = k === 'dorm_application' ? !!a[k] : a[k] ?? null; if (old !== v[k]) patch[k] = v[k]; });
  return { a, n, patch, abroad: isAbroad(n), dirty: Object.keys(patch).length > 0 };
}
/* 빠진 항목과 확인할 점 */
function stayMiss(n) {
  const m = [];
  if (isAbroad(n)) { if (!n.arrival_date) m.push('입국일자'); if (!n.arrival_flight) m.push('항공편'); }
  if (n.dorm_application) { if (!dormRoom(n.dorm_room)) m.push('룸타입'); if (!n.dorm_in_date) m.push('입실일자'); }
  return m;
}
const stayOdd = n => (isAbroad(n) && n.arrival_date && n.dorm_application && n.dorm_in_date && n.dorm_in_date < n.arrival_date ? '입실일자가 입국일자보다 빠릅니다' : '');
const stayMatch = (n, k) => (k === 'abroad' ? isAbroad(n) : k === 'dorm' ? !!n.dorm_application : k === 'early' ? dormEarlyOf(n).days > 0 : k === 'miss' ? stayMiss(n).length > 0 : true);
/* 걸러 보기는 단추를 누를 때만 다시 적용합니다 (입력하는 도중에 줄이 사라지지 않도록) */
function staySetFilter(k) {
  stayFilter = k;
  $$('.stay-r').forEach(tr => { tr.style.display = stayMatch(stayRead(tr).n, k) ? '' : 'none'; });
  stayRefresh();
}
function stayRefresh() {
  const all = $$('.stay-r').map(tr => ({ tr, ...stayRead(tr) }));
  const edit = can.edit() && stayOn();
  all.forEach(({ tr, n, abroad, dirty }) => {
    tr.classList.toggle('dirty', dirty);
    ['.st-ad', '.st-fl'].forEach(c => { tr.querySelector(c).disabled = !edit || !abroad; });
    tr.querySelector('.st-in').disabled = !edit || !n.dorm_application;
    const d = n.dorm_application ? dormRoom(n.dorm_room) : null, e = dormEarlyOf(n), miss = stayMiss(n);
    const bad = (n.dorm_application && dormInBad(n.dorm_in_date)) || stayOdd(n);
    tr.querySelector('.st-fee').innerHTML = (n.dorm_application
      ? `<b>${d ? won(d.amt + e.amt) : '-'}</b>${e.days ? `<div class="small stay-early">선입사 ${e.days}일${e.rate ? ` × ${won(e.rate)} = ${won(e.amt)}` : ' · 룸타입을 고르세요'}</div>` : n.dorm_in_date ? '<div class="muted small">선입사 비용 없음</div>' : ''}`
      : '<span class="muted">-</span>')
      + (bad ? `<div class="small stay-bad">${esc(bad)}</div>` : '') + (miss.length ? `<div class="small stay-miss">입력 필요: ${miss.join(', ')}</div>` : '');
  });
  const strip = $('#stayStrip');
  if (strip) strip.innerHTML = STAY_FILTERS.map(([k, l]) => `<button type="button" class="d2-f ${stayFilter === k ? 'on' : ''}" aria-pressed="${stayFilter === k}" onclick="staySetFilter('${k}')">${l} <b>${all.filter(x => stayMatch(x.n, k)).length}</b></button>`).join('');
  const n = all.filter(x => x.dirty).length;
  $('#stay-cnt').textContent = n ? `저장하지 않은 변경 ${n}명` : '';
}
const stayDirty = () => $$('.stay-r').some(tr => stayRead(tr).dirty);
function stayClose() {
  if (stayDirty() && !confirm('저장하지 않은 내용이 있습니다. 저장하지 않고 닫을까요?')) return;
  closeModal($('.stay-r').closest('.backdrop'));
}
async function saveStay() {
  if (!can.edit() || !stayOn()) return;
  const box = $('#stay-err'), list = $$('.stay-r').map(tr => ({ tr, ...stayRead(tr) })).filter(x => x.dirty);
  const show = m => { box.textContent = m; box.classList.toggle('hide', !m); if (m) box.scrollIntoView({ block: 'center' }); };
  if (!list.length) { show(''); toast('바뀐 내용이 없습니다.'); return; }
  const errs = [];
  const yearOk = d => !d || /^20\d{2}-/.test(d);
  list.forEach(({ n }) => {
    if (!yearOk(n.arrival_date) || !yearOk(n.dorm_in_date)) errs.push(`${n.name_ko}: 날짜의 연도를 확인하세요 (4자리)`);
    else if (dormInBad(n.dorm_in_date)) errs.push(`${n.name_ko}: ${dormInBad(n.dorm_in_date)}`);
  });
  if (errs.length) { show(errs.join('\n')); return; }
  const odd = list.filter(x => stayOdd(x.n));
  if (odd.length && !confirm(`입실일자가 입국일자보다 빠른 학생이 있습니다: ${odd.map(x => x.n.name_ko).join(', ')}\n그대로 저장할까요?`)) return;
  const btn = $('#stay-save'); btn.disabled = true;
  let ok = 0; const fail = [];
  for (const { a, patch } of list) {
    // 권한 때문에 한 줄도 바뀌지 않으면 DB가 오류 없이 빈 결과를 주므로 그 경우도 실패로 봅니다
    try {
      const { data, error } = await sb.from('applicants').update(patch).eq('id', a.id).select('id');
      if (error || !data || !data.length) fail.push(`${a.name_ko}: ${error ? errMsg(error) : '저장되지 않았습니다 (수정 권한 확인)'}`);
      else { Object.assign(a, patch); ok++; }
    } catch (e) { fail.push(`${a.name_ko}: ${errMsg(e)}`); }
  }
  btn.disabled = false;
  show(fail.join('\n'));
  stayRefresh();
  if (S.tab === 'dash' && $('#tbody')) renderTable();
  toast(fail.length ? `${ok}명 저장, ${fail.length}명 실패` : `${ok}명의 입국·입실 정보를 저장했습니다.`, fail.length ? 'err' : 'ok');
}

/* ---------- 기숙사 신청자 엑셀 ---------- */
function exportDorm() {
  if (!can.broad()) { toast('이 작업을 할 권한이 없습니다.', 'err'); return; }
  if (!window.XLSX) { toast('엑셀 라이브러리를 불러오지 못했습니다.', 'err'); return; }
  if ($('.stay-r') && stayDirty()) { toast('저장하지 않은 내용이 있습니다. 먼저 저장한 뒤 내려받으세요.', 'err'); return; }
  const list = stayApps().filter(a => a.dorm_application);
  if (!list.length) { toast('등록완료자 중 기숙사를 신청한 학생이 없습니다.', 'err'); return; }
  const p = dormPeriod();
  const head = ['NO', '접수번호', '한글성명', '영문성명', '성별', '국적', '학과', '신청기간', '룸타입', '입실일자', '입사구분', '선입사 일수', '1일 숙박비', '선입사 비용', '기숙사비', '비용 합계', '입국일자', '항공편', '비고'];
  const first = 4, last = first + list.length - 1; // 1행 표시 문구, 3행 제목, 4행부터 명단
  const sum = { t: 0, e: 0, d: 0 };
  const rows = list.map((a, i) => {
    const d = dormRoom(a.dorm_room), e = dormEarlyOf(a), r = first + i, [period, room] = d ? d.ko.split(' · ') : ['', ''];
    const fee = d ? d.amt : null, early = e.days && !e.rate ? null : e.amt;
    sum.e += early || 0; sum.d += fee || 0; sum.t += (early || 0) + (fee || 0);
    const kind = !a.dorm_in_date ? '' : !p ? '' : a.dorm_in_date < p.regular ? '선입사' : a.dorm_in_date === p.regular ? '정규입사' : '정규 입사일 이후';
    const miss = [!d && '룸타입 미정', !a.dorm_in_date && '입실일자 미입력'].filter(Boolean).join(', ');
    return [i + 1, a.receipt_no, a.name_ko, a.name_en || '', a.gender || '', a.nationality || '', deptName(a.department_id), period, room, a.dorm_in_date || '', kind,
      e.days, e.days && e.rate ? e.rate : null, e.days && !e.rate ? null : { t: 'n', f: `L${r}*M${r}`, v: e.amt }, fee, { t: 'n', f: `N${r}+O${r}`, v: (early || 0) + (fee || 0) },
      isAbroad(a) ? a.arrival_date || '' : '', isAbroad(a) ? a.arrival_flight || '' : '', miss];
  });
  const total = head.map(() => ''); total[0] = '합계'; total[1] = `${list.length}명`;
  [['N', 13, sum.e], ['O', 14, sum.d], ['P', 15, sum.t]].forEach(([c, i, v]) => { total[i] = { t: 'n', f: `SUM(${c}${first}:${c}${last})`, v }; });
  const mark = typeof privMarkText === 'function' ? privMarkText() : '개인정보 포함 · 외부 반출 금지';
  const ws = XLSX.utils.aoa_to_sheet([[mark], [], head, ...rows, total]);
  for (let r = first; r <= last + 1; r++) ['M', 'N', 'O', 'P'].forEach(c => { const x = ws[c + r]; if (x && x.t === 'n') x.z = '#,##0'; });
  ws['!cols'] = [5, 14, 14, 26, 6, 12, 20, 10, 24, 12, 15, 11, 11, 12, 12, 12, 12, 12, 24].map(wch => ({ wch }));
  ws['!autofilter'] = { ref: `A3:S${last}` };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '기숙사 신청자');
  XLSX.writeFile(wb, `기숙사신청자_${S.term.name}_${todayYMD()}.xlsx`);
  if (typeof logAccess === 'function') logAccess('기숙사 신청자 명단 내려받기', list.map(a => a.id), `${list.length}명`);
  toast(`기숙사 신청자 ${list.length}명을 내보냈습니다. 개인정보가 들어 있으니 안전하게 보관하세요.`);
}

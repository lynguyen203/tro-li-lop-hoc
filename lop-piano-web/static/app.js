const $ = s => document.querySelector(s);
const esc = v => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BO_URL = '';   // dán link file BoCauHoi_LopPiano.xlsx trên Drive của bạn
let phienTab = sessionStorage.getItem('phien') || '';   // mỗi tab một phiên đăng nhập riêng
let me, db, sheet = '02_HocVien', dirty = false, logs = [], timer;

function msg(t) { const m = $('#msg'); m.textContent = t; m.hidden = false; clearTimeout(timer); timer = setTimeout(() => m.hidden = true, 4500); }
async function api(url, body, raw) {
  const o = body === undefined ? {headers: {'X-Phien': phienTab}} : {method: 'POST', headers: {'X-Phien': phienTab, 'Content-Type': raw ? 'application/octet-stream' : 'application/json'}, body: raw ? body : JSON.stringify(body)};
  const r = await fetch(url, o), j = await r.json();
  if (!r.ok) {
    if (r.status === 401 && me) { dirty = false; sessionStorage.removeItem('phien'); location.reload(); }
    if (url !== '/api/login') msg(j.error);
    throw new Error(j.error);
  }
  return j;
}
const leave = () => !dirty || confirm('Có thay đổi chưa lưu. Bỏ thay đổi?');

const TABS = [['home', 'Tổng quan'], ['data', 'Dữ liệu'], ['skills', 'Tính năng'], ['logs', 'Nhật ký chạy'], ['guide', 'Hướng dẫn']];
const QUYEN = {gv: ['home', 'data', 'skills', 'logs', 'guide'], ph: ['home', 'skills', 'logs', 'guide'], khach: ['home', 'skills'], tv: ['home', 'skills', 'logs', 'guide']};
const HINT = {gv: 'Bấm Chạy để lấy bản nháp ngay, hoặc sao chép lệnh để Claude thực hiện.',
  ph: 'Phụ huynh chạy được Học phí tháng và Lịch & nghỉ lễ, kết quả chỉ gồm thông tin gia đình bạn.',
  khach: 'Khách được xem các tính năng, chưa được chạy.',
  tv: 'Tư vấn viên trả lời câu hỏi ở nút Hỏi đáp, chưa chạy được tính năng.'};
function show(id) {
  if (!QUYEN[me.role].includes(id)) return;
  TABS.forEach(([t]) => $('#' + t).hidden = t !== id);
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.t === id));
  if (id === 'logs') loadLogs();
  if (id === 'home') doors();
  scrollTo(0, 0);
}
async function enter() {
  const tabs = QUYEN[me.role];
  $('#gate').hidden = true; $('#app').hidden = false; $('#who').textContent = '👤 ' + me.label;
  $('#nav').innerHTML = TABS.filter(([t]) => tabs.includes(t)).map(([t, n]) => `<button data-t="${t}">${n}</button>`).join('');
  document.querySelectorAll('#nav button').forEach(b => b.onclick = () => show(b.dataset.t));
  $('#godata').hidden = me.role !== 'gv';
  $('#skhint').textContent = HINT[me.role];
  $('#loghint').textContent = me.role === 'gv' ? 'Ghi theo tên đăng nhập.' : 'Các lượt của bạn.';
  if (me.role === 'gv') await loadData();
  await loadSkills(); show('home'); chatInit();
  if (tabs.includes('guide')) $('#gtext').textContent = (await api('/api/guide')).md;
}
async function doors() {
  const s = await api('/api/summary');
  const n = document.querySelectorAll('#cards .card').length;
  const all = [['data', s.hoc_vien, me.role === 'ph' ? 'Học viên của gia đình' : 'Học viên đang học', me.role === 'gv' ? 'Xem và cập nhật hồ sơ' : 'Theo dữ liệu hiện tại'],
    ['data', s.bang, 'Bảng dữ liệu', 'Giáo viên, lịch, tiến độ, học phí'],
    ['skills', n, 'Tính năng', 'Học phí, báo cáo, lịch, giáo án'],
    ['logs', s.luot_chay, 'Lượt chạy', 'Xem lại kết quả cũ']].filter(x => x[1] !== undefined);
  $('#doors').innerHTML = all.map(([go, v, ten, p]) => `<button data-go="${QUYEN[me.role].includes(go) ? go : 'skills'}"><b>${v}</b><strong>${ten}</strong><span>${p}</span></button>`).join('');
}
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) show(b.dataset.go); });

/* Bàn phím piano bấm được */
const VN = {C: 'Đô', D: 'Rê', E: 'Mi', F: 'Fa', G: 'Son', A: 'La', B: 'Si'}, SEMI = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11};
const WHITE = [4, 5].flatMap(o => [...'CDEFGAB'].map(l => l + o));
const KEYS = WHITE.map(n => `<button type="button" class="w" data-n="${n}" aria-label="${VN[n[0]]} ${n[1]}">${VN[n[0]]}</button>`).join('') +
  WHITE.map((n, i) => 'EB'.includes(n[0]) ? '' : `<button type="button" class="b" style="left:${(i + 1) / WHITE.length * 100}%" data-n="${n[0]}#${n[1]}" aria-label="${VN[n[0]]} thăng ${n[1]}"></button>`).join('');
document.querySelectorAll('.kb').forEach(kb => kb.innerHTML = KEYS);
function staff(name) {
  let h = [0, 1, 2, 3, 4].map(i => `<path d="M8 ${90 - i * 12}H292" stroke="currentColor"/>`).join('') + '<text x="14" y="87" font-size="50" fill="currentColor">\u{1D11E}</text>';
  if (name) {
    const step = 'CDEFGAB'.indexOf(name[0]) + 7 * name.slice(-1) - 30, y = 90 - step * 6, up = step < 4;
    for (let k = -2; k >= step; k -= 2) h += `<path d="M146 ${90 - k * 6}h28" stroke="currentColor"/>`;
    for (let k = 10; k <= step; k += 2) h += `<path d="M146 ${90 - k * 6}h28" stroke="currentColor"/>`;
    h += `<ellipse cx="160" cy="${y}" rx="8" ry="5.6" fill="currentColor"/><path d="M${up ? 167.4 : 152.6} ${y}v${up ? -38 : 38}" stroke="currentColor" stroke-width="1.6"/>`;
    if (name[1] === '#') h += `<text x="134" y="${y + 7}" font-size="22" fill="currentColor">♯</text>`;
  }
  $('#staff').innerHTML = h;
}
let ac;
$('#kb').onclick = e => {
  const k = e.target.closest('button'); if (!k) return;
  const n = k.dataset.n, sharp = n[1] === '#', midi = 12 * (+n.slice(-1) + 1) + SEMI[n[0]] + (sharp ? 1 : 0);
  ac = ac || new AudioContext(); ac.resume();
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
  o.type = 'triangle'; o.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + 1.2); o.connect(g).connect(ac.destination); o.start(); o.stop(t + 1.3);
  $('#kb .on')?.classList.remove('on'); k.classList.add('on'); staff(n);
  $('#note').textContent = `${VN[n[0]]}${sharp ? ' thăng' : ''} (${n.replace('#', '♯')})`;
};
staff();

const LOGIN = {gv: 'Mã giáo viên, ví dụ GV_01', ph: 'Mã phụ huynh, ví dụ PH_01', tv: 'Mã tư vấn viên, ví dụ TV_01', khach: 'Tên của bạn'};
function roleChanged() { const n = $('#name'); n.placeholder = LOGIN[$('#login').elements.role.value]; n.setAttribute('aria-label', n.placeholder); n.value = ''; $('#lerr').textContent = ''; }
$('#login').onchange = e => { if (e.target.name === 'role') { roleChanged(); $('#name').focus(); } };
$('#login').onsubmit = async e => {
  e.preventDefault(); $('#lerr').textContent = '';
  try { me = await api('/api/login', {role: e.target.elements.role.value, value: $('#name').value}); }
  catch (x) { $('#lerr').textContent = x.message; return; }
  phienTab = me.phien; sessionStorage.setItem('phien', phienTab);
  enter();
};
$('#out').onclick = async () => { if (leave()) { dirty = false; await api('/api/logout', {}); sessionStorage.removeItem('phien'); location.reload(); } };
window.onbeforeunload = e => { if (dirty) e.preventDefault(); };

async function loadData() { db = await api('/api/data'); dirty = false; draw(); }
function draw() {
  $('#sheets').innerHTML = Object.entries(db.sheets).map(([n, s]) => `<button class="${n === sheet ? 'on' : ''}" data-s="${n}">${n} (${s.rows.length})</button>`).join('');
  document.querySelectorAll('#sheets button').forEach(b => b.onclick = async () => { if (!leave()) return; if (dirty) await loadData(); sheet = b.dataset.s; $('#q').value = ''; draw(); });
  const s = db.sheets[sheet];
  $('#table').innerHTML = '<table><tr>' + s.columns.map(c => `<th>${esc(c)}</th>`).join('') + '<th></th></tr>' +
    s.rows.map((r, i) => `<tr data-i="${i}">` + r.map((v, j) => `<td><input data-j="${j}" class="${/Email|SĐT/.test(s.columns[j]) ? 'kin' : ''}" value="${esc(v)}"></td>`).join('') +
      '<td><button class="del" title="Xóa dòng">✕</button></td></tr>').join('') + '</table>';
  filter();
}
function filter() { const q = $('#q').value.toLowerCase(); document.querySelectorAll('#table tr[data-i]').forEach(tr => tr.hidden = !db.sheets[sheet].rows[tr.dataset.i].join(' ').toLowerCase().includes(q)); }
$('#q').oninput = filter;
$('#table').oninput = e => { db.sheets[sheet].rows[e.target.closest('tr').dataset.i][e.target.dataset.j] = e.target.value; dirty = true; };
$('#table').onclick = e => { if (!e.target.classList.contains('del')) return; db.sheets[sheet].rows.splice(e.target.closest('tr').dataset.i, 1); dirty = true; draw(); };
$('#add').onclick = () => { const s = db.sheets[sheet]; s.rows.push(s.columns.map(() => '')); dirty = true; $('#q').value = ''; draw(); $('#table').scrollTop = 1e9; };
$('#save').onclick = async () => { const r = await api('/api/save', {sheet, rev: db.rev, rows: db.sheets[sheet].rows}); await loadData(); msg(r.changes ? `Đã lưu ${r.changes} thay đổi` : 'Không có gì thay đổi'); };
$('#reveal').onclick = () => $('#table').classList.toggle('mask');
$('#imp').onclick = () => $('#file').click();
$('#file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f || !confirm(`Thay dữ liệu các sheet trùng tên bằng file "${f.name}"? (Bản cũ được sao lưu)`)) return;
  const r = await api('/api/import', f, true); await loadData(); msg('Đã nhập: ' + r.done.join(', '));
};

const month = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const today = () => month() + '-' + String(new Date().getDate()).padStart(2, '0');
const FIELDS = {
  thang: () => `<label>Tháng<input type="month" name="thang" value="${month()}" required></label>`,
  hom_nay: () => `<label>Tính từ ngày<input type="date" name="hom_nay" value="${today()}"></label>`,
  tuan_tu: () => `<label>Tuần bắt đầu từ (làm tròn tới Thứ 2)<input type="date" name="tuan_tu" value="${today()}"></label>`,
  ma_hv: () => `<label>Mã học viên (trống = tất cả)<input name="ma_hv" placeholder="HV_02"></label>`,
  tat_ca: () => `<label><input type="checkbox" name="tat_ca" checked> Soạn cho mọi kỳ nghỉ sắp tới (bỏ chọn = đúng quy tắc trước 3 ngày)</label>`,
  luong: () => `<label>Luồng<select name="luong"><option value="A">A. Cập nhật tiến độ (Thứ 7)</option><option value="B">B. Cập nhật thời khóa biểu (cuối tháng)</option><option value="C">C. Lịch nghỉ lễ (ngày 1, GV_01)</option></select></label>`,
};
const params = f => Object.fromEntries([...f.elements].filter(e => e.name).map(e => [e.name, e.type === 'checkbox' ? e.checked : e.value]));
async function loadSkills() {
  const list = await api('/api/skills');
  $('#cards').innerHTML = list.map(s => `<div class="card"><h3>${esc(s.ten)}</h3><form data-id="${s.id}">${s.fields.map(f => FIELDS[f]()).join('')}
    <button class="pri" ${s.duoc_chay ? '' : 'disabled title="Tài khoản này chưa được chạy tính năng này"'}>▶ Chạy</button>${me.role === 'gv' ? '<button type="button" class="copy">Sao chép lệnh cho Claude</button>' : ''}</form>
        </div>`).join('');
  const gv = me.role === 'gv';
  $('#cards').insertAdjacentHTML('beforeend', `<div class="card"><h3>Cập nhật bộ câu hỏi</h3><form id="qaform">
    <label>File BoCauHoi_LopPiano.xlsx mới nhất<input type="file" accept=".xlsx" ${gv ? '' : 'disabled'}></label>
    <button class="pri" ${gv ? '' : 'disabled title="Chỉ giáo viên được cập nhật"'}>▶ Chạy</button>${gv && BO_URL ? `<a class="btn" target="_blank" rel="noopener" href="${BO_URL}">Mở file trên Drive</a>` : ''}</form><p id="qakq" role="status"></p></div>`);
  $('#qaform').onsubmit = async e => {
    e.preventDefault();
    const file = e.target.querySelector('input').files[0];
    if (!file) return msg('Chọn file Excel trước.');
    if (dirty) return msg('Lưu dữ liệu trước khi cập nhật.');
    const b = e.submitter; b.disabled = true; $('#qakq').textContent = '';
    try {
      const r = await api('/api/chat/update', file, true);
      await loadData(); $('#qakq').textContent = 'Đã cập nhật. ' + r.tom_tat; chatLoad(true);
    } catch (x) { $('#qakq').textContent = x.message; }
    finally { b.disabled = false; }
  };
  document.querySelectorAll('#cards form:not(#qaform)').forEach(f => {
    const s = list.find(x => x.id === f.dataset.id);
    f.onsubmit = async e => {
      e.preventDefault();
      if (!s.duoc_chay) return;
      if (dirty) return msg('Lưu dữ liệu trước khi chạy skill.');
      const b = e.submitter; b.disabled = true;
      try {
        const r = await api('/api/run', {skill: s.id, params: params(f)});
        $('#result').hidden = false; $('#rtitle').textContent = r.title; $('#frame').src = r.url; $('#ropen').href = r.url;
        $('#result').scrollIntoView({behavior: 'smooth'});
      } finally { b.disabled = false; }
    };
    const copy = f.querySelector('.copy');
    if (copy) copy.onclick = async () => {
      const p = params(f), text = s.prompt.replace(/\{(\w+)\}/g, (_, k) => p[k] || '').replace(/ +/g, ' ');
      try { await navigator.clipboard.writeText(text); msg('Đã sao chép: ' + text); } catch { prompt('Sao chép lệnh:', text); }
    };
  });
}
$('#print').onclick = () => $('#frame').contentWindow.print();

async function loadLogs() {
  logs = await api('/api/log');
  const opt = (el, all, vals) => { const cur = el.value; el.innerHTML = `<option value="">${all}</option>` + vals.map(v => `<option>${esc(v)}</option>`).join(''); el.value = vals.includes(cur) ? cur : ''; };
  opt($('#luser'), 'Tất cả người dùng', [...new Set(logs.map(l => l.user))]);
  opt($('#ltype'), 'Tất cả hoạt động', [...new Set(logs.map(l => l.loai))]);
  drawLogs();
}
function drawLogs() {
  const u = $('#luser').value, t = $('#ltype').value;
  $('#logtable').innerHTML = '<table><tr><th>Thời gian</th><th>Người dùng</th><th>Loại</th><th>Nội dung</th><th>Kết quả</th></tr>' +
    logs.filter(l => (!u || l.user === u) && (!t || l.loai === t)).map(l => `<tr><td>${esc(l.luc)}</td><td>${esc(l.user)}</td><td>${esc(l.loai)}</td><td>${esc(l.noi_dung)}</td><td>${l.link ? `<a href="${esc(l.link)}" target="_blank">Xem lại</a>` : ''}</td></tr>`).join('') + '</table>';
}
$('#luser').onchange = $('#ltype').onchange = drawLogs; $('#lreload').onclick = loadLogs;
roleChanged();
if (phienTab) fetch('/api/me', {headers: {'X-Phien': phienTab}}).then(r => r.ok ? r.json() : null).then(u => { if (u) { me = u; enter(); } });

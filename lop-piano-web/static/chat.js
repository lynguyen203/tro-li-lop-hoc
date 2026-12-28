/* Chatbox: hỏi trợ lý, chuyển câu hỏi cho giáo viên, giáo viên trả lời */
let cdata = {tin: [], goi_y: [], cho: [], phien: []}, ctab = 'chat', cpoll, moi = 0, nhay, daXem, thay = new Set();
const bong = (lop, html) => `<div class="bb ${lop}">${html}</div>`;

const BAN = 'Hệ thống hiện đang bận tiếp nhận nhiều câu hỏi khác, vui lòng để lại thông tin email/SĐT, tư vấn viên sẽ liên hệ.';
const DA_GUI = 'Chúng tôi đã gửi câu hỏi đến tư vấn viên, bạn hãy chờ thông báo sớm nhất.';
const nhanVien = () => me.role === 'gv' || me.role === 'tv';
const dau = m => m.trang_thai + (m.qua_han ? '!' : '');

const KET_THUC = 'Phiên trò chuyện 15 phút đã kết thúc. Hãy bắt đầu phiên mới.';
const phien = () => cdata.phien || [];
const chuaXem = () => [...cdata.tin, ...phien()].filter(m => m.moi);
const dangXemMoi = () => me.role === 'khach' ? (ctab === 'tuvan' && phien().some(p => p.moi)) || (ctab === 'chat' && cdata.tin.some(m => m.moi))
  : me.role === 'tv' ? ctab === 'hoithoai' && phien().some(p => p.moi) : ctab === 'chat' && cdata.tin.some(m => m.moi);
const TIEU_DE = document.title;
function huyHieu() {
  const bao = Math.max(chuaXem().length, moi);                     // cập nhật người hỏi chưa xem
  const n = (nhanVien() ? (cdata.cho || []).length : 0) + bao;
  $('#chatn').hidden = !n; $('#chatn').textContent = n || '';
  const can = bao > 0 && ($('#chat').hidden || document.hidden);
  $('#chatbtn').classList.toggle('nhay', can);
  if (can && !nhay) nhay = setInterval(() => document.title = document.title === TIEU_DE ? '🔔 Có câu trả lời mới' : TIEU_DE, 1000);
  if (!can && nhay) { clearInterval(nhay); nhay = null; document.title = TIEU_DE; }
  // đang mở khung chat và đang nhìn tab: đánh dấu đã xem sau vài giây nhấp nháy
  if (!$('#chat').hidden && !document.hidden && dangXemMoi() && !daXem)
    daXem = setTimeout(async () => { await api('/api/chat/seen', {}); daXem = null; moi = 0; await chatLoad(); chatDraw(); }, 5000);
}
document.addEventListener('visibilitychange', () => { if (me) huyHieu(); });
const BAN_TRANG = document.querySelector('meta[name=ban]')?.content;
function keng() {                                  // tiếng báo ngắn; trình duyệt chặn thì bỏ qua
  try {
    ac = ac || new AudioContext(); ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.frequency.value = 880; g.gain.setValueAtTime(.2, t); g.gain.exponentialRampToValueAtTime(.001, t + .5);
    o.connect(g).connect(ac.destination); o.start(); o.stop(t + .5);
  } catch {}
}
function baoNguoiHoi(tab) {                        // tự mở khung chat đúng mục có câu trả lời
  ctab = tab; $('#chat').hidden = false; $('#chatbtn').setAttribute('aria-expanded', true); keng();
}
async function chatLoad(cuon, lanDau) {
  const d = await api('/api/chat');
  if (BAN_TRANG && d.ban !== BAN_TRANG && !$('#cinput').value) return location.reload();
  const doi = khoaVe(d) !== khoaVe(cdata);
  const cuP = Object.fromEntries(phien().map(p => [p.id, p]));
  if (!lanDau) {
    const cu = new Set((cdata.cho || []).map(m => m.id));
    if ((d.cho || []).some(m => !cu.has(m.id))) msg('🔔 Có câu hỏi mới đang chờ bạn trả lời.');
    const truoc = Object.fromEntries(cdata.tin.map(m => [m.id, dau(m)]));
    const n = d.tin.filter(m => truoc[m.id] && truoc[m.id] !== dau(m) && (m.qua_han || /da_dap|cho_gv/.test(m.trang_thai))).length;
    if (d.tin.some(m => m.moi && !thay.has(m.id + dau(m)))) msg('🔔 Bạn có câu trả lời mới.');
    if (n && $('#chat').hidden) moi += n;
    for (const p of d.phien || []) {
      const c = cuP[p.id];
      if (p.dong && c && !c.dong) msg('⏰ ' + KET_THUC);
      else if (p.moi && (!c || p.tin.length > c.tin.length)) msg(me.role === 'tv' ? '🔔 Khách vừa nhắn trong phiên tư vấn.' : '🔔 Tư vấn viên vừa trả lời bạn.');
    }
  }
  // khách: vừa có phiên mới thì chuyển sang khung tư vấn viên
  // người hỏi: có tin mới từ tư vấn viên/giáo viên thì mở thẳng khung chat
  const tinTV = me.role === 'khach' && d.phien.some(p => p.moi && (!cuP[p.id] || p.tin.length > cuP[p.id].tin.length));
  const tinTL = !nhanVien() && d.tin.some(m => m.moi && !thay.has(m.id + dau(m)));
  const moiMo = tinTV || tinTL;
  d.phien.forEach(p => p.ketThuc = Date.now() + p.con_lai * 1000);
  cdata = d; d.tin.filter(m => m.moi).forEach(m => thay.add(m.id + dau(m)));
  if (moiMo) baoNguoiHoi(tinTV ? 'tuvan' : 'chat');
  if (ctab === 'tuvan' && !phien().length) ctab = 'chat';
  veTab(); huyHieu();
  if (doi || cuon || moiMo) chatDraw(cuon || moiMo);
}
// bỏ đồng hồ đếm ngược khi so sánh, để không vẽ lại mỗi lần tải
const khoaVe = d => JSON.stringify(d, (k, v) => k === 'con_lai' || k === 'ketThuc' ? undefined : v);
function veTab() {
  const co = {chat: me.role !== 'tv', tuvan: me.role === 'khach' && phien().length > 0, cho: nhanVien(), hoithoai: me.role === 'tv'};
  document.querySelectorAll('[data-ctab]').forEach(x => { x.hidden = !co[x.dataset.ctab]; x.classList.toggle('on', x.dataset.ctab === ctab); });
  $('#ctabs').hidden = Object.values(co).filter(Boolean).length < 2;
  $('[data-ctab=hoithoai]').textContent = 'Hội thoại' + (phien().filter(p => !p.dong).length ? ` (${phien().filter(p => !p.dong).length})` : '');
}
const dongHo = p => `<span class="dongho" data-het="${p.ketThuc}">${conLai(p.ketThuc)}</span>`;
const conLai = het => { const s = Math.max(0, Math.round((het - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
setInterval(() => {
  let het = false;
  document.querySelectorAll('.dongho').forEach(e => { e.textContent = conLai(+e.dataset.het); het ||= Date.now() >= +e.dataset.het; });
  if (het) chatLoad();
}, 1000);
const dongThoai = (p, toiLa) => p.tin.map(t => bong(t.ai === toiLa ? 'me' : 'bot' + (p.moi && t === p.tin[p.tin.length - 1] ? ' nhay' : ''),
  (t.ai === toiLa ? '' : `<small>${esc(t.ai === 'tv' ? p.tv : p.khach)}</small>`) + esc(t.noi_dung))).join('');
const hetPhien = (p, ten) => `<div class="ketthuc"><b>${ten ? esc(ten) + ': ' : ''}${KET_THUC}</b><button class="pri" data-moiphien="${p.id}">Bắt đầu phiên mới</button></div>`;
const veKhach = () => phien().map(p => p.dong ? hetPhien(p)
  : `<div class="pdau">Trò chuyện riêng với ${esc(p.tv)} · còn ${dongHo(p)}</div>` + dongThoai(p, 'khach')).join('');
const veTuVan = () => phien().map(p => p.dong ? hetPhien(p, p.khach)
  : `<div class="pkhoi"><div class="pdau">${esc(p.khach)} · còn ${dongHo(p)}</div>${dongThoai(p, 'tv')}<div class="pgui"><input maxlength="500" data-k="${p.id}" aria-label="Nhắn khách" placeholder="Nhắn khách…"><button class="pri" data-gui="${p.id}">Gửi</button></div></div>`).join('')
  || bong('bot', 'Chưa có phiên trò chuyện nào. Phiên mở khi bạn trả lời câu hỏi của khách.');
function tin(m) {
  let h = bong('me', esc(m.hoi)) + bong('bot', `<small>${esc(m.tro_ly)}</small>${esc(m.dap)}` + (m.trang_thai === 'goi_y_gv' ? `<input maxlength="300" aria-label="Lời nhắn thêm" placeholder="Nhắn thêm (ví dụ số điện thoại)"><button data-send="${m.id}">Gửi câu hỏi cho giáo viên</button>` : ''));
  if (m.phien) h += bong('bot', m.phien_dong ? 'Phiên trò chuyện với tư vấn viên về câu này đã kết thúc.' : 'Tư vấn viên đã trả lời ở mục <b>Tư vấn viên</b>.');
  if (m.trang_thai === 'cho_tv' && !m.dap.includes(DA_GUI)) h += bong('bot', DA_GUI);
  if (m.trang_thai === 'cho_gv') h += bong(m.moi ? 'bot nhay' : 'bot', 'Câu hỏi của bạn đã được chuyển tới giáo viên, sẽ trả lời bạn sớm.');
  if (m.qua_han) h += bong('bot', m.lien_he ? `Đã ghi nhận ${esc(m.lien_he)}. Tư vấn viên sẽ liên hệ với bạn.`
    : `${BAN}<input maxlength="100" aria-label="Email hoặc số điện thoại" placeholder="Email hoặc số điện thoại"><button data-contact="${m.id}">Gửi thông tin</button>`);
  const sang = m.moi ? 'bot nhay' : 'bot';
  if (m.tv_dap) h += bong(sang, `<small>${esc(/^Tư vấn/.test(m.tv) ? m.tv : 'Tư vấn viên ' + m.tv)}</small>${esc(m.tv_dap)}`);
  if (m.gv_dap) h += bong(sang, `<small>Giáo viên ${esc(m.gv)}</small>${esc(m.gv_dap)}`);
  return h;
}
const lichSu = m => `<div class="truoc">` + (m.truoc ? `<b>Trước đó hỏi:</b> ${esc(m.truoc.hoi)}\n<b>Đã trả lời:</b> ${esc(m.truoc.dap)}\n` : '') +
  `<b>Hệ thống vừa trả lời:</b> ${esc(m.dap)}</div>`;
const daXuLy = m => bong('bot', `<small>${esc(m.user)} · ${esc(m.luc)}</small>${esc(m.hoi)}<div class="truoc"><b>Trả lời cuối:</b> ` +
  esc(m.gv_dap ? `Giáo viên ${m.gv}: ${m.gv_dap}` : m.tv_dap ? m.tv_dap : 'Đã chuyển giáo viên, đang chờ.') + '</div>');
const choThe = m => bong('bot', `<small>${esc(m.user)} · ${esc(m.luc)}${m.qua_han ? ' · QUÁ HẠN' : ''}</small>${lichSu(m)}<b>Câu hỏi:</b> ${esc(m.hoi)}${m.them ? '\n' + esc(m.them) : ''}` +
  `${m.lien_he ? '\nLiên hệ: ' + esc(m.lien_he) : ''}${me.role === 'gv' && m.tv ? '\n(Tư vấn viên ' + esc(m.tv) + ' chuyển)' : ''}` +
  `<input data-k="${m.id}" maxlength="500" aria-label="Trả lời" placeholder="Nhập câu trả lời"><button class="pri" data-reply="${m.id}">Trả lời</button>` +
  (me.role === 'tv' ? ` <button data-forward="${m.id}">Chuyển giáo viên</button>` : ''));
function chatDraw(cuon) {
  const box = $('#cmsgs'), ls = (cdata.lich_su || []).filter(m => m.trang_thai !== 'cho_tv');
  // giữ lại nội dung đang gõ dở khi vẽ lại
  const khoa = i => i.dataset.k || i.parentElement.querySelector('[data-send],[data-contact]')?.dataset.send || i.getAttribute('aria-label') + i.closest('.bb')?.textContent;
  const nhap = Object.fromEntries([...box.querySelectorAll('input')].map(i => [khoa(i), i.value]));
  const dangGo = box.contains(document.activeElement) ? khoa(document.activeElement) : null;
  const oDuoi = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  box.innerHTML = ctab === 'cho' ? ((cdata.cho || []).map(choThe).join('') || bong('bot', 'Không có câu hỏi nào đang chờ.')) +
      (ls.length ? '<div class="muc">Đã xử lý</div>' + ls.map(daXuLy).join('') : '')
    : ctab === 'tuvan' ? veKhach() : ctab === 'hoithoai' ? veTuVan()
    : bong('bot', '<small>Lễ tân</small>Chào bạn, bạn cần hỏi gì?') + cdata.tin.map(tin).join('');
  box.querySelectorAll('input').forEach(i => { const k = khoa(i); if (nhap[k]) i.value = nhap[k]; if (k === dangGo) i.focus(); });
  const mo = phien().some(p => !p.dong);
  $('#chint').innerHTML = ctab === 'chat' ? cdata.goi_y.map(q => `<button data-q="${esc(q)}">${esc(q)}</button>`).join('') : '';
  $('#cform').hidden = !(ctab === 'chat' || (ctab === 'tuvan' && mo));
  $('#cinput').placeholder = ctab === 'tuvan' ? 'Nhắn tư vấn viên…' : 'Nhập câu hỏi…';
  if (cuon || oDuoi) box.scrollTop = box.scrollHeight;
}
function chatOpen(on) {
  $('#chat').hidden = !on; $('#chatbtn').setAttribute('aria-expanded', on);
  if (on && me.role === 'khach' && phien().some(p => p.moi)) ctab = 'tuvan';
  huyHieu();
  if (on) { chatLoad(true); $('#cinput').focus(); }
}
async function guiPhien(id, text) {
  try { await api('/api/chat/phien/gui', {id, text}); }
  finally { await chatLoad(true); }
}
async function chatAsk(text) {
  // đang trong phiên riêng: nhắn thẳng cho tư vấn viên
  if (ctab === 'tuvan') {
    const p = phien().find(p => !p.dong);
    if (p) return guiPhien(p.id, text).catch(() => { $('#cinput').value = text; });
  }
  // hiện câu hỏi ngay trong khung, rồi mới chờ máy chủ
  const box = $('#cmsgs');
  box.insertAdjacentHTML('beforeend', bong('me', esc(text)) + bong('bot', 'Đang gửi…'));
  box.scrollTop = box.scrollHeight;
  try { await api('/api/chat', {text}); }
  catch (x) {
    box.lastElementChild.textContent = 'Chưa gửi được: ' + x.message;
    $('#cinput').value = text;          // giữ lại để gửi lại
    return;
  }
  await chatLoad(true);
}
function chatInit() {
  ctab = me.role === 'tv' ? 'cho' : 'chat';
  veTab();
  chatLoad(true, true).then(() => { if (me.role === 'tv') chatOpen(true); if (nhanVien() && cdata.cho.length) msg(`🔔 Có ${cdata.cho.length} câu hỏi đang chờ bạn trả lời.`); });
  clearInterval(cpoll); cpoll = setInterval(() => chatLoad(), 4000);
}
$('#chatbtn').onclick = () => chatOpen($('#chat').hidden);
$('#chatx').onclick = () => chatOpen(false);
$('#cform').onsubmit = async e => { e.preventDefault(); const t = $('#cinput').value.trim(); if (!t) return; $('#cinput').value = ''; await chatAsk(t); };
$('#chat').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.q) return chatAsk(d.q);
  if (d.ctab) { ctab = d.ctab; veTab(); huyHieu(); return chatDraw(true); }
  const o = b.parentElement.querySelector('input');
  if (d.gui) { const t = o.value.trim(); if (!t) return o.focus(); o.value = ''; return guiPhien(d.gui, t).catch(() => {}); }
  if (d.moiphien) { await api('/api/chat/phien/dong', {id: d.moiphien}); if (me.role === 'khach') ctab = 'chat'; await chatLoad(true); if (me.role === 'khach') $('#cinput').focus(); return; }
  if (d.send) await api('/api/chat/send', {id: d.send, them: o.value});
  else if (d.forward) await api('/api/chat/forward', {id: d.forward});
  else if (d.reply) { if (!o.value.trim()) return o.focus(); await api('/api/chat/reply', {id: d.reply, text: o.value}); }
  else if (d.contact) { if (!o.value.trim()) return o.focus(); await api('/api/chat/contact', {id: d.contact, lien_he: o.value}); }
  else return;
  if (o) o.value = '';
  await chatLoad(); chatDraw(true);
};
$('#cmsgs').addEventListener('keydown', e => {           // Enter trong ô nhắn của tư vấn viên
  if (e.key === 'Enter' && !e.isComposing) e.target.parentElement.querySelector('[data-gui],[data-reply]')?.click();
});

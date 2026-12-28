/**
 * Máy chủ của website Lớp học piano, chạy trên Google Apps Script.
 * Dữ liệu nằm trong Google Sheet gắn với script; mail gửi từ tài khoản Google đã triển khai.
 *
 * Script Properties (Cài đặt dự án > Thuộc tính tập lệnh):
 *   ADMIN_PASSWORD  bắt buộc, tối thiểu 10 ký tự
 *   ADMIN_EMAIL     tùy chọn, nơi nhận đăng ký; để trống thì dùng tài khoản triển khai
 */
const COLS = {
  lessons: ['id','stage','order','level','title','topic','difficulty','summary','content','staff','link'],
  sheets: ['id','title','composer','group','difficulty','key','note','link'],
  stages: ['id','order','title','level','goal'],
  questions: ['id','level','text','staff','a','b','c','d','correct'],
  regs: ['id','created','status','name','age','guardian','email','phone','level','time','goal','note'],
  students: ['id','name','guardian','email','start','status','note','reg'],
  progress: ['id','student','lesson','status','date']
};
const PUBLIC = ['lessons','sheets','stages','questions'];
const PRIVATE = ['regs','students','progress']; // chỉ trả về khi giáo viên đã đăng nhập
const REG_LABELS = { name:'Họ tên học viên', age:'Tuổi', guardian:'Phụ huynh', email:'Email', phone:'Điện thoại',
  level:'Trình độ', time:'Thời gian có thể học', goal:'Mục tiêu', note:'Ghi chú' };

/** Chạy một lần trong trình soạn thảo để cấp quyền và tạo các trang tính. */
function setup() {
  Object.keys(COLS).forEach(tab_);
  MailApp.getRemainingDailyQuota();
  const p = prop_('ADMIN_PASSWORD');
  console.log(p && p.length >= 10 ? 'Sẵn sàng triển khai.' : 'Chưa có ADMIN_PASSWORD (tối thiểu 10 ký tự).');
}

function doGet() {
  return ContentService.createTextOutput('Máy chủ Lớp học piano đang chạy.');
}
function doPost(e) {
  return ContentService.createTextOutput(api(e.postData.contents)).setMimeType(ContentService.MimeType.JSON);
}

function api(json) {
  try { return JSON.stringify(route_(JSON.parse(json))); }
  catch (err) {
    if (!err.shown) console.error(err);
    return JSON.stringify({ error: err.shown ? err.message : 'Hệ thống gặp lỗi, hãy thử lại sau.' });
  }
}

function route_(r) {
  if (r.action === 'load') return PUBLIC.reduce((o, k) => { o[k] = read_(k); return o; }, {});
  if (r.action === 'register') return register_(r.item || {});
  if (r.action === 'login') return login_(r.password);
  if (!r.token || !CacheService.getScriptCache().get('t:' + String(r.token).slice(0, 80))) fail_('Phiên quản trị đã hết hạn. Hãy tải lại trang và đăng nhập.');
  if (r.action === 'regs') return PRIVATE.reduce((o, k) => { o[k] = read_(k); return o; }, {});
  if (r.action === 'seed') return seed_(r.data);
  if (!Object.prototype.hasOwnProperty.call(COLS, r.kind)) fail_('Loại dữ liệu không hợp lệ.');
  if (r.action === 'save') return lock_(() => ({ ok: true, item: save_(r.kind, r.item || {}) }));
  if (r.action === 'remove') return lock_(() => {
    const n = find_(r.kind, r.id);
    if (n) tab_(r.kind).deleteRow(n);
    if (n && r.kind === 'students') { // xóa luôn tiến độ của học viên
      const t = tab_('progress');
      read_('progress').filter(p => p.student === String(r.id)).forEach(p => t.deleteRow(find_('progress', p.id)));
    }
    return { ok: true };
  });
  fail_('Thao tác không hợp lệ.');
}

function login_(pw) {
  const c = CacheService.getScriptCache(), real = prop_('ADMIN_PASSWORD'), n = Number(c.get('fails') || 0);
  if (!real || real.length < 10) fail_('Chưa đặt ADMIN_PASSWORD (tối thiểu 10 ký tự) trong Script Properties.');
  if (n >= 10) fail_('Nhập sai quá nhiều lần. Hãy thử lại sau 10 phút.');
  if (pw !== real) { c.put('fails', String(n + 1), 600); fail_('Mật khẩu không đúng.'); }
  const token = Utilities.getUuid() + Utilities.getUuid();
  c.put('t:' + token, '1', 21600);
  return { token: token };
}

function register_(x) {
  if (x.website) return { ok: true, mailed: true }; // bẫy bot
  const max = { name:80, age:3, guardian:80, email:120, phone:20, level:20, time:120, goal:200, note:1000 }, item = {};
  Object.keys(max).forEach(k => { item[k] = String(x[k] == null ? '' : x[k]).trim().slice(0, max[k]); });
  if (!item.name) fail_('Thiếu họ tên học viên.');
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(item.email)) fail_('Email không hợp lệ.');
  if (!/^[0-9+ .\-]{8,20}$/.test(item.phone)) fail_('Số điện thoại không hợp lệ.');
  // Giới hạn để form không bị lợi dụng gửi mail hàng loạt.
  lock_(() => {
    const c = CacheService.getScriptCache(), k = 'm:' + Utilities.base64EncodeWebSafe(item.email.toLowerCase());
    const all = Number(c.get('regs') || 0);
    if (c.get(k)) fail_('Email này vừa gửi đăng ký. Hãy thử lại sau 10 phút.');
    if (all >= 20) fail_('Đang có quá nhiều đăng ký. Hãy thử lại sau ít phút.');
    save_('regs', Object.assign(item, { created: new Date().toISOString(), status: 'Mới' }));
    c.put(k, '1', 600);
    c.put('regs', String(all + 1), 600);
  });
  let mailed = false;
  try {
    MailApp.sendEmail({
      to: prop_('ADMIN_EMAIL') || Session.getEffectiveUser().getEmail(), replyTo: item.email,
      subject: 'Đăng ký học piano: ' + item.name.replace(/[\r\n]+/g, ' '),
      body: Object.keys(REG_LABELS).filter(k => item[k]).map(k => REG_LABELS[k] + ': ' + item[k]).join('\n')
    });
    mailed = true;
    MailApp.sendEmail({
      to: item.email, subject: 'Đã nhận đăng ký học piano',
      body: 'Chào bạn,\n\nLớp học piano đã nhận được đăng ký của bạn. Giáo viên sẽ liên hệ qua email hoặc điện thoại.\n\nNếu bạn không gửi đăng ký này, hãy bỏ qua mail.'
    });
  } catch (err) { console.error(err); }
  return { ok: true, mailed: mailed };
}

function save_(kind, x) {
  const item = {};
  COLS[kind].forEach(k => { item[k] = String(x[k] == null ? '' : x[k]).slice(0, 40000); });
  if (item.link && !/^https:\/\//.test(item.link)) fail_('Link phải bắt đầu bằng https://');
  const n = item.id && find_(kind, item.id);
  if (!item.id) item.id = Utilities.getUuid();
  tab_(kind).getRange(n || tab_(kind).getLastRow() + 1, 1, 1, COLS[kind].length).setValues([row_(kind, item)]);
  return item;
}

function seed_(data) {
  return lock_(() => {
    if (PUBLIC.some(k => tab_(k).getLastRow() > 1)) fail_('Kho đã có dữ liệu nên không nạp nội dung mẫu.');
    PUBLIC.forEach(k => {
      const rows = (data[k] || []).map(x => row_(k, x));
      if (rows.length) tab_(k).getRange(2, 1, rows.length, COLS[k].length).setValues(rows);
    });
    return { ok: true };
  });
}

// Dấu ' đầu ô buộc Google Sheet lưu dạng chữ: giữ số 0 đầu và không chạy công thức lạ.
function row_(kind, x) { return COLS[kind].map(k => (x[k] == null || x[k] === '' ? '' : "'" + x[k])); }

function read_(kind) {
  const t = tab_(kind), n = t.getLastRow() - 1;
  if (n < 1) return [];
  return t.getRange(2, 1, n, COLS[kind].length).getValues().filter(r => r[0] !== '')
    .map(r => COLS[kind].reduce((o, k, i) => { o[k] = r[i]; return o; }, {}));
}
function find_(kind, id) {
  const t = tab_(kind), n = t.getLastRow() - 1;
  const i = n < 1 ? -1 : t.getRange(2, 1, n, 1).getValues().findIndex(r => String(r[0]) === String(id));
  return i < 0 ? 0 : i + 2;
}
function tab_(kind) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let t = ss.getSheetByName(kind);
  if (!t) { t = ss.insertSheet(kind); t.getRange(1, 1, 1, COLS[kind].length).setValues([COLS[kind]]); t.setFrozenRows(1); }
  return t;
}
function lock_(fn) {
  const l = LockService.getScriptLock();
  l.waitLock(15000);
  try { const r = fn(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); }
}
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function fail_(m) { const e = new Error(m); e.shown = true; throw e; }

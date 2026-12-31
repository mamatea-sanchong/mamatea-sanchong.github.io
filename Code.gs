/**
 * 紅茶媽媽三重神農店：訂單後端（Google Apps Script）
 * 網站送出訂單 → 寫進這份 Google 試算表的「訂單」分頁 → 推播到店長的 LINE
 * 部署成「網頁應用程式」後，把 …/exec 網址填到網站 data.js 的 orderEndpoint
 *
 * 要設定的值放在「專案設定 → 指令碼屬性」，不要寫在程式裡：
 *   LINE_TOKEN   LINE Messaging API 的 Channel access token（長期）
 *   NOTIFY_TO    要收通知的 LINE userId（U 開頭）或群組 groupId（C 開頭），可用逗號隔開放多個
 *   BIND_CODE    （選填）想把通知改送到群組時用的暗號，例如 shennong-2026
 *   NOTIFY_EMAIL （選填）LINE 送不出去時改寄到這個 Email，可用逗號隔開放多個；沒填就寄給部署這個程式的 Google 帳號
 *   （SECRET、KEY_VER 會自動產生，用來保護「接單」「今日訂單」「列印」連結，不用自己填）
 *
 * 店員離職、或「今日訂單」連結可能外流時：編輯器選 changeKeys 執行，舊的今日訂單連結和 POS 列印鑰匙就失效，
 * 執行紀錄會給新的連結（POS 要把新的列印鑰匙貼進 設定.json）。
 *
 * LINE 免費額度（每月 200 則）用完或 LINE 出問題時，訂單會改寄 Email，不會漏掉。
 * 本月用量到 80%、100% 時，LINE 和 Email 各提醒一次；每天開店前的摘要也會附上本月用量。
 *
 * 接單流程：LINE 通知卡片上有「接單／無法接單」按鈕 → 店員按了 → 試算表「處理狀態」寫入「已接單」
 * → 客人的訂單頁面自動顯示「已接單」。飲料做好按「完成」，客人會看到「可以來取餐／已出發」。
 * 揪團：網站開團 → 同事各自點 →「揪團」分頁記錄每團 → 主揪送出時變成一張普通訂單（每杯標明是誰的）。
 * 「處理狀態」欄是下拉選單（已接單／無法接單／已完成／已取消），直接在試算表選也會顯示給客人看。
 *
 * 第一次貼上這版：編輯器上方函式選 setup → 執行（授權、加下拉選單和顏色、裝提醒排程），再部署新版本。
 * 排程每 5 分鐘跑一次：
 *   - 訂單 10 分鐘沒人接、取餐時間在 90 分鐘內 → LINE 再提醒一次（每張只提醒一次）
 *   - 每天開店前 30 分鐘 → LINE 傳今天的訂單摘要和「今日訂單」頁面連結
 */

// 這個 Apps Script 部署後的網址（和網站 data.js 的 orderEndpoint 一樣）
var WEB_URL = 'https://script.google.com/macros/s/AKfycbzk2CTeRzCQkpwKTYddIx7swi7cGdcXuW6FDVyTdTAJFWwbbKmS1uHj9znbSvXQ5G1c/exec';
var TZ = 'Asia/Taipei';
var MIN_LEAD = 15;   // 後端最後一道關：取餐時間至少要比現在晚幾分鐘（網站本身是 40 分鐘）

var SHEET_NAME = '訂單';
var HEADERS = ['訂單編號', '下單時間', '取餐方式', '日期', '時間', '姓名', '電話', '公司', '地址', '距離',
               '品項', '杯數', '金額', '備註', 'LINE 通知', '處理狀態', '接單時間', '查詢碼', '優惠', '原因', '列印', '統編'];
var COL_NOTE = 14, COL_NOTIFY = 15, COL_STATUS = 16, COL_TIME = 17, COL_TOKEN = 18, COL_PROMO = 19, COL_REASON = 20, COL_PRINTED = 21, COL_TAX = 22;
var NCOL = HEADERS.length;
var STATUSES = ['已接單', '無法接單', '已完成', '已取消'];
var REASONS = ['品項售完', '這個時段太滿', '超出外送範圍', '今天臨時公休'];
var WD = ['日', '一', '二', '三', '四', '五', '六'];
// 營業時間（和網站 data.js 一樣）：用來決定開店前什麼時候傳今日摘要
var HOURS = { 1: '11:00', 2: '11:00', 3: '11:00', 4: '11:00', 5: '11:00', 6: '12:00' };
var REMIND_AFTER = 10, REMIND_WITHIN = 90, SUMMARY_BEFORE = 30;  // 分鐘
var READY_BEFORE = 15;  // 預訂單（取餐前 1 小時以上下的單）已接單的，取餐前幾分鐘再提醒一次「該做了」
// 防灑單：RATE_WINDOW 分鐘內，同一支電話最多 RATE_PER_TEL 張、全站最多 RATE_ALL 張（真的生意很好被擋到，就把數字調大）
var RATE_WINDOW = 10, RATE_PER_TEL = 3, RATE_ALL = 15;

function doGet(e) {
  var q = (e && e.parameter) || {};
  if (q.a === 'status') return json_(orderStatus(q.no, q.t, q.tel));
  if (q.a === 'staff') return staffPage_(q.no, q.k, q.m);
  if (q.a === 'set') return quickSet_(q.no, q.k, q.s);
  if (q.a === 'today') return todayPage_(q.d, q.k);
  if (q.a === 'cancel') return json_(customerCancel(q.no, q.t));
  if (q.a === 'print') return json_(printQueue_(q.k));
  if (q.a === 'printed') return json_(markPrinted_(q.k, q.no));
  if (q.a === 'group') { var gr = groupGet(q.g, q.k); gr.v = 2; return json_(gr); }   // v：後台版本，網站用來判斷新功能（統編）能不能開
  return json_({ ok: true, service: '神農店訂單' });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** 網站按「送出訂單」時呼叫 */
function submitOrder(o) {
  if (!o || o.website) return { ok: false, error: '訂單格式不正確' }; // 機器人填了隱藏欄位
  var err = checkOrder_(o) || checkTime_(o);
  if (err) return { ok: false, error: err };

  var lock = LockService.getScriptLock(), orderNo, token, row;
  lock.waitLock(10000);
  try {
    var limited = rateLimit_(o.tel);
    if (limited) return { ok: false, error: limited };
    // 揪團的主揪送出整團：確認是主揪本人、這團還沒送過
    var grp = null;
    if (o.gid) {
      grp = groupRow_(o.gid);
      if (!grp || String(o.gkey || '') !== grp.v[G.KEY]) return { ok: false, error: '揪團連結不正確' };
      if (grp.v[G.STATUS] === '已送出') return { ok: false, error: '這團已經送出過了，訂單 ' + grp.v[G.ORDER] };
    }
    var sheet = getSheet_();
    var now = new Date();
    // 編號用「取餐日」：明天取的單是明天的日期，店員當天好找
    var prefix = String(o.day).slice(5, 7) + String(o.day).slice(8, 10) + '-';
    // 用這一天最大的號碼 +1（刪過列也不會重號）
    var maxNo = 0, lastRow = sheet.getLastRow();
    if (lastRow >= 2) sheet.getRange(Math.max(2, lastRow - 499), 1, lastRow - Math.max(2, lastRow - 499) + 1, 1).getValues()
      .forEach(function (r) { var x = String(r[0]); if (x.indexOf(prefix) === 0) maxNo = Math.max(maxNo, Number(x.slice(prefix.length)) || 0); });
    orderNo = prefix + ('00' + (maxNo + 1)).slice(-3);

    var cups = o.items.reduce(function (s, l) { return s + (Number(l.qty) || 0); }, 0);
    var itemsTxt = o.items.map(function (l) { return l.name + ' ×' + l.qty + '（' + l.opts + '）單價 $' + l.unit + (l.who ? '｜' + l.who : ''); }).join('\n');
    token = Utilities.getUuid().replace(/-/g, '').slice(0, 12);
    var promo = (o.discount ? (o.promo || '優惠') + ' −' + o.discount + '　' : '') + (o.code ? '碼:' + o.code + '　' : '') + (Number(o.bags) > 0 ? '塑膠袋×' + Number(o.bags) : '');

    // 客人打的字一律用 safe_ 包起來，開頭是 = + - @ 也不會被試算表當成公式
    sheet.appendRow([orderNo, now, safe_(o.mode), o.day, o.time, safe_(o.name, 40), "'" + String(o.tel).slice(0, 60), safe_(o.company, 60),
                     safe_(o.addr, 200), safe_(o.dist, 30), safe_(itemsTxt, 5000), cups, Number(o.total), safe_((grp ? '【揪團 ' + o.gid + '】' : '') + (o.note || ''), 500),
                     '通知中', '', '', token, safe_(promo.trim(), 200), '', '', taxTxt_(o)]);
    row = sheet.getLastRow();
    if (grp) grp.sheet.getRange(grp.row, G.STATUS + 1, 1, 2).setValues([['已送出', orderNo]]);
  } finally {
    lock.releaseLock();
  }
  // 先存進試算表再通知：LINE 送不出去會改寄 Email
  var via = pushLine_([orderCard_(o, orderNo)], orderMail_(o, orderNo));
  sheet.getRange(row, COL_NOTIFY).setValue(via === 'line' ? '已通知' : via === 'email' ? '已寄 Email' : '未通知');
  return { ok: true, orderNo: orderNo, notified: !!via, token: token };
}

/** 統編欄：12345678　公司抬頭（統編前面加 ' 才不會被試算表吃掉開頭的 0） */
function taxTxt_(o) { return o.taxId ? "'" + String(o.taxId).slice(0, 8) + (o.taxTitle ? '　' + safe_(o.taxTitle, 60).replace(/^'/, '') : '') : ''; }

/** 存進試算表的文字：開頭是 = + - @ 的前面加 '，避免被當成公式；順便限制長度 */
function safe_(s, max) {
  s = String(s == null ? '' : s).slice(0, max || 100);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

/** 防灑單：同一支電話、全站在 RATE_WINDOW 分鐘內的單數有上限。被擋回傳錯誤訊息，沒擋回傳 '' */
function rateLimit_(tel) {
  var c = CacheService.getScriptCache(), now = Date.now(), win = RATE_WINDOW * 60000;
  var recent = function (k) {
    try { return JSON.parse(c.get(k) || '[]').filter(function (t) { return now - t < win; }); } catch (e) { return []; }
  };
  var key = 'rl:' + telDigits_(tel), mine = recent(key), all = recent('rl:all');
  if (mine.length >= RATE_PER_TEL) return '剛剛已經送出好幾張單，請稍等幾分鐘再下單';
  if (all.length >= RATE_ALL) {
    if (!c.get('rl:warned')) {
      c.put('rl:warned', '1', RATE_WINDOW * 60);
      pushLine_('⚠️ ' + RATE_WINDOW + ' 分鐘內收到 ' + RATE_ALL + ' 張以上的線上訂單，之後的單暫時擋下，請客人打電話訂購。\n' +
        '如果不是真的生意，可能有人惡意灑單，請看一下試算表。真的太忙也可以把 Code.gs 的 RATE_ALL 調大。');
    }
    return '目前線上訂單太多，請直接打電話訂購';
  }
  mine.push(now); all.push(now);
  c.put(key, JSON.stringify(mine), RATE_WINDOW * 60);
  c.put('rl:all', JSON.stringify(all), RATE_WINDOW * 60);
  return '';
}

function checkOrder_(o) {
  if (!o.items || !o.items.length) return '沒有品項';
  if (o.items.length > 60) return '品項太多，請直接打電話訂購';
  if (o.items.some(function (l) { return String(l.who || '').length > 300; })) return '名字太長';
  if (!o.name || !o.tel) return '請填姓名和電話';
  if (String(o.tel).length > 60 || String(o.tel).replace(/\D/g, '').length < 8) return '電話格式不對';
  if (o.mode !== '自取' && !o.addr) return '外送要填地址';
  if (o.taxId && !/^\d{8}$/.test(String(o.taxId))) return '統一編號格式不對';
  var sum = o.items.reduce(function (s, l) {
    return s + Math.max(0, Number(l.unit) || 0) * Math.max(0, Math.min(99, Number(l.qty) || 0));
  }, 0);
  var disc = Number(o.discount) || 0;
  var bags = Math.max(0, Math.min(99, Math.floor(Number(o.bags) || 0)));
  if (Number(o.bagFee || 0) !== bags) return '塑膠袋金額有誤，請重新整理網頁再下單';
  if (sum !== Number(o.subtotal) || disc < 0 || disc > Math.floor(sum / 2) || sum - disc + bags !== Number(o.total))
    return '金額計算有誤，請重新整理網頁再下單';
  return '';
}

/** 擋掉已經過了的時段（例如客人開著舊網頁，過了截止時間才按送出） */
function checkTime_(o) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.day || '') || !/^\d{2}:\d{2}$/.test(o.time || '')) return '請選取餐日期和時間';
  var earliest = Utilities.formatDate(new Date(Date.now() + MIN_LEAD * 60000), TZ, 'yyyy-MM-dd HH:mm');
  if (o.day + ' ' + o.time < earliest) return '這個時段已經來不及了，請重新整理網頁再選時間';
  return '';
}

/** 取餐日：今天／明天／⚠️ 預訂 11/22（日），店員一眼分得出來 */
function dayWord_(day) {
  var today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var tmr = Utilities.formatDate(new Date(Date.now() + 864e5), TZ, 'yyyy-MM-dd');
  var d = String(day || '').replace(/\//g, '-');
  if (d === today) return '今天';
  var m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  var md = m ? (+m[2]) + '/' + (+m[3]) + '（' + WD[new Date(+m[1], +m[2] - 1, +m[3]).getDay()] + '）' : d;
  return d === tmr ? '明天 ' + md : '⚠️ 預訂 ' + md;
}
function telDigits_(tel) { return String(tel || '').split(/／|#|分機|轉|ext/i)[0].replace(/[^\d]/g, ''); }

/** LINE 通知：一張卡片，最上面是取餐日和時間，下面是品項，按鈕在同一張 */
function orderCard_(o, no) {
  var when = dayWord_(o.day) + ' ' + o.time + ' ' + o.mode;
  var cups = o.items.reduce(function (s, l) { return s + l.qty; }, 0);
  var T = function (text, opt) { var x = { type: 'text', text: String(text).slice(0, 300) || ' ', wrap: true }; for (var k in opt) x[k] = opt[k]; return x; };
  var body = [];
  o.items.slice(0, 30).forEach(function (l) {
    body.push({ type: 'box', layout: 'horizontal', margin: 'md', contents: [
      { type: 'box', layout: 'vertical', flex: 5, contents: [T(l.name + ' ×' + l.qty, { weight: 'bold' }), T(l.opts + (l.who ? '\n👤 ' + l.who : ''), { size: 'sm', color: '#666666' })] },
      T('$' + l.unit * l.qty, { flex: 2, align: 'end' })] });
  });
  if (Number(o.bags) > 0) body.push(T('塑膠袋 ×' + Number(o.bags) + '　$' + Number(o.bagFee), { size: 'sm', margin: 'md' }));
  body.push({ type: 'separator', margin: 'lg' });
  if (o.discount) body.push(T('優惠：' + (o.promo || '優惠') + '　−$' + o.discount, { size: 'sm', color: '#3e5b45', margin: 'md' }));
  if (o.code) body.push(T('優惠碼：' + o.code, { size: 'sm', color: '#3e5b45' }));
  body.push(T('共 ' + cups + ' 杯　合計 $' + o.total, { weight: 'bold', size: 'lg', margin: 'md' }));
  if (o.taxId) body.push(T('🧾 發票統編 ' + o.taxId + (o.taxTitle ? '　' + o.taxTitle : ''), { color: '#a8322a', weight: 'bold', margin: 'md' }));
  if (o.note) body.push(T('📝 客人備註：' + o.note, { color: '#a8322a', weight: 'bold', margin: 'md' }));
  if (o.addr) body.push(T('📍 ' + (o.company ? o.company + '　' : '') + o.addr + '（' + o.dist + '）', { size: 'sm', margin: 'md' }));
  var staffUrl = staffUrl_(no);
  // 店員只用 LINE：接單、做好了都是按一下就完成；無法接單或要看細節才進接單頁
  var setUrl = function (st) { return setUrl_(no, st); };
  var footer = [
    { type: 'box', layout: 'horizontal', spacing: 'sm', contents: [
      { type: 'button', style: 'primary', color: '#3e5b45', action: { type: 'uri', label: '✅ 接單', uri: setUrl('已接單') } },
      { type: 'button', style: 'primary', color: '#3f5b74', action: { type: 'uri', label: '🧋 做好了', uri: setUrl('已完成') } }] },
    { type: 'box', layout: 'horizontal', spacing: 'sm', contents: [
      { type: 'button', style: 'secondary', height: 'sm', action: { type: 'uri', label: '❌ 無法接單', uri: staffUrl + '&m=no' } },
      { type: 'button', style: 'secondary', height: 'sm', action: { type: 'uri', label: '📄 看明細', uri: staffUrl } }] }];
  var td = telDigits_(o.tel);
  if (td) footer.push({ type: 'button', style: 'secondary', action: { type: 'uri', label: '📞 打給 ' + String(o.name).slice(0, 8), uri: 'tel:' + td } });
  return { type: 'flex', altText: ('🧋 ' + when + '｜' + cups + ' 杯 $' + o.total + '｜' + no).slice(0, 400),
    contents: { type: 'bubble',
      header: { type: 'box', layout: 'vertical', backgroundColor: dayWord_(o.day) === '今天' ? '#e3e9e1' : '#f1e7da', contents: [
        T(when, { weight: 'bold', size: 'xl' }), T((o.gid ? '👥 揪團｜' : '') + '訂單 ' + no + '｜' + o.name + ' ' + o.tel, { size: 'sm', color: '#555555' })] },
      body: { type: 'box', layout: 'vertical', contents: body },
      footer: { type: 'box', layout: 'vertical', spacing: 'sm', contents: footer } } };
}

function staffUrl_(no) { return WEB_URL + '?a=staff&no=' + encodeURIComponent(no) + '&k=' + staffKey_(no); }
function setUrl_(no, st) { return WEB_URL + '?a=set&no=' + encodeURIComponent(no) + '&k=' + staffKey_(no) + '&s=' + encodeURIComponent(st); }

/** LINE 送不出去時寄的 Email：內容和 LINE 卡片一樣，按鈕改成連結 */
function orderMail_(o, no) {
  var cups = o.items.reduce(function (s, l) { return s + (Number(l.qty) || 0); }, 0);
  return '🧋 新的線上訂單 ' + no + '\n' +
    dayWord_(o.day) + ' ' + o.time + ' ' + o.mode + '\n' +
    o.name + '　' + o.tel + (o.addr ? '\n📍 ' + (o.company ? o.company + '　' : '') + o.addr + '（' + o.dist + '）' : '') + '\n\n' +
    o.items.map(function (l) { return l.name + ' ×' + l.qty + '（' + l.opts + '）$' + l.unit * l.qty + (l.who ? '　👤 ' + l.who : ''); }).join('\n') + '\n' +
    (Number(o.bags) > 0 ? '塑膠袋 ×' + Number(o.bags) + '　$' + Number(o.bagFee) + '\n' : '') +
    (o.discount ? '優惠：' + (o.promo || '優惠') + '　−$' + o.discount + '\n' : '') +
    (o.code ? '優惠碼：' + o.code + '\n' : '') +
    '共 ' + cups + ' 杯　合計 $' + o.total + '\n' +
    (o.taxId ? '🧾 發票統編 ' + o.taxId + (o.taxTitle ? '　' + o.taxTitle : '') + '\n' : '') +
    (o.note ? '📝 客人備註：' + o.note + '\n' : '') + '\n' +
    '✅ 接單：' + setUrl_(no, '已接單') + '\n\n' +
    '🧋 做好了：' + setUrl_(no, '已完成') + '\n\n' +
    '❌ 無法接單／📄 看明細：' + staffUrl_(no);
}

/** 「今日訂單」頁的鑰匙：可以看今天以後的所有訂單、改任何一張單的狀態。執行 changeKeys 就換一把 */
function todayKey_() { return staffKey_('today' + (PropertiesService.getScriptProperties().getProperty('KEY_VER') || '')); }
/** POS 自動列印專用鑰匙：只能拿待列印的單、標記已印。執行 changeKeys 也會一起換 */
function printKey_() { return staffKey_('print' + (PropertiesService.getScriptProperties().getProperty('KEY_VER') || '')); }

function staffKey_(no) {
  var p = PropertiesService.getScriptProperties(), secret = p.getProperty('SECRET');
  if (!secret) { secret = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('SECRET', secret); }
  return Utilities.computeHmacSha256Signature(String(no), secret)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('').slice(0, 20);
}

/** 用訂單編號找試算表的那一列（從最新的往回找） */
function findRow_(sheet, no) {
  var last = sheet.getLastRow();
  if (!no || last < 2) return 0;
  var start = Math.max(2, last - 499);
  var ids = sheet.getRange(start, 1, last - start + 1, 1).getValues();
  for (var i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === String(no)) return start + i;
  return 0;
}

/**
 * 客人查訂單：訂單編號、電話二擇一
 * - 只給訂單編號 → 回傳那一張
 * - 只給電話（完整號碼）→ 回傳這支電話最近 5 張訂單
 * 回傳狀態、取餐時間和品項明細，不回傳姓名、電話、地址、備註
 */
function orderStatus(no, token, tel) {
  no = String(no || '').trim();
  var sheet = getSheet_(), notFound = { ok: false, error: '查不到訂單，請確認訂單編號或電話' };
  var pick = function (v) {
    // 明細：品項、杯數、金額。姓名、電話、地址、備註不回傳（只用訂單編號也查得到，所以不放個人資料）
    return { orderNo: v[0], status: String(v[COL_STATUS - 1]).trim(), at: v[COL_TIME - 1], mode: v[2], day: v[3], time: v[4],
             dist: v[9], items: v[10], cups: v[11], total: v[12], reason: v[COL_REASON - 1] || '' };
  };
  if (no) {
    var row = findRow_(sheet, no);
    if (!row) return notFound;
    var one = pick(sheet.getRange(row, 1, 1, NCOL).getDisplayValues()[0]);
    var res = { ok: true, orders: [one] };
    for (var k in one) res[k] = one[k];
    return res;
  }
  var digits = String(tel || '').split(/#|分機|轉|ext/i)[0].replace(/\D/g, '');
  if (digits.length < 8) return { ok: false, error: '請輸入訂單編號，或下單時留的完整電話' };
  var last = sheet.getLastRow();
  if (last < 2) return notFound;
  var first = Math.max(2, last - 499);
  var rows = sheet.getRange(first, 1, last - first + 1, NCOL).getDisplayValues(), found = [];
  for (var i = rows.length - 1; i >= 0 && found.length < 5; i--) {
    var phones = String(rows[i][6]).split('／').map(function (x) { return x.split(/#|分機|轉|ext/i)[0].replace(/\D/g, ''); });
    if (phones.indexOf(digits) >= 0) found.push(pick(rows[i]));
  }
  return found.length ? { ok: true, orders: found } : notFound;
}

/** 客人在店家接單前自己取消（要有下單時拿到的查詢碼） */
function customerCancel(no, token) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getSheet_(), row = findRow_(sheet, no);
    if (!row) return { ok: false, error: '查不到訂單' };
    var v = sheet.getRange(row, 1, 1, NCOL).getDisplayValues()[0];
    if (!token || String(token) !== v[COL_TOKEN - 1]) return { ok: false, error: '只能在下單的手機上取消' };
    var st = String(v[COL_STATUS - 1]).trim();
    if (st === '已取消') return { ok: true, status: st };
    if (st) return { ok: false, error: '店家已經處理這張單，要取消請打電話' };
    sheet.getRange(row, COL_STATUS, 1, 2).setValues([['已取消', "'" + Utilities.formatDate(new Date(), TZ, 'M/d HH:mm')]]);
    pushLine_('🚫 客人取消了訂單 ' + no + '\n' + dayWord_(v[3]) + ' ' + v[4] + ' ' + v[2] + '｜' + v[5] + '\n不用做這張了。');
    return { ok: true, status: '已取消' };
  } finally {
    lock.releaseLock();
  }
}

/* =====================================================================
 * 揪團：主揪開一團 → 把連結傳到公司群組 → 同事各自點自己的飲料、留名字
 * → 主揪看到全部，一次送出（就是一張普通訂單，每杯標明是誰的，滿 10 杯照樣打預購折扣）
 * 資料放在「揪團」分頁，一團一列；大家點的飲料以 JSON 存在最後一欄
 * ===================================================================== */
var GROUP_SHEET = '揪團';
var GROUP_HEADERS = ['團號', '開團時間', '主揪', '電話', '取餐日', '時間', '加點截止', '主揪碼', '狀態', '訂單編號', '名單'];
var G = { ID: 0, CREATED: 1, HOST: 2, TEL: 3, DAY: 4, TIME: 5, DEADLINE: 6, KEY: 7, STATUS: 8, ORDER: 9, MEMBERS: 10 };
var GROUP_MAX_PEOPLE = 60, GROUP_MAX_LINES = 20;
// 防灑：RATE_WINDOW 分鐘內，同一支電話最多開 2 團、全站最多開 6 團；同一團最多改 60 次、全站加點最多 200 次
var G_NEW_PER_TEL = 2, G_NEW_ALL = 6, G_JOIN_PER_GROUP = 60, G_JOIN_ALL = 200;
/** 計數器：key 在 RATE_WINDOW 分鐘內超過 max 次回傳 true（並記下這一次） */
function overLimit_(key, max) {
  var c = CacheService.getScriptCache(), now = Date.now(), win = RATE_WINDOW * 60000, list;
  try { list = JSON.parse(c.get(key) || '[]').filter(function (t) { return now - t < win; }); } catch (e) { list = []; }
  if (list.length >= max) return true;
  list.push(now);
  c.put(key, JSON.stringify(list), RATE_WINDOW * 60);
  return false;
}
var GROUP_ACTIONS = {
  'group-new': function (b) { return groupNew(b); },
  'group-join': function (b) { return groupJoin(b); },
  'group-del': function (b) { return groupDel(b); },
  'group-close': function (b) { return groupClose(b); }
};

function groupSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(GROUP_SHEET);
  if (!sh) {
    sh = ss.insertSheet(GROUP_SHEET);
    sh.appendRow(GROUP_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, GROUP_HEADERS.length).setFontWeight('bold');
  }
  return sh;
}
function groupRow_(gid) {
  gid = String(gid || '').trim();
  if (!/^[A-Za-z0-9]{6,12}$/.test(gid)) return null;
  var sh = groupSheet_(), last = sh.getLastRow();
  if (last < 2) return null;
  var first = Math.max(2, last - 999);
  var rows = sh.getRange(first, 1, last - first + 1, GROUP_HEADERS.length).getDisplayValues();
  for (var i = rows.length - 1; i >= 0; i--) if (rows[i][G.ID] === gid) return { sheet: sh, row: first + i, v: rows[i] };
  return null;
}
function groupMembers_(g) { try { return JSON.parse(g.v[G.MEMBERS] || '[]'); } catch (e) { return []; } }
function groupNowStr_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'); }
function groupOpen_(g) { return !g.v[G.STATUS] && groupNowStr_() < g.v[G.DEADLINE]; }
function groupId_() {
  var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789', s = '';
  for (var i = 0; i < 8; i++) s += abc.charAt(Math.floor(Math.random() * abc.length));
  return s;
}
function groupKey_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 16); }

/** 主揪開團 */
function groupNew(b) {
  if (!b || b.website) return { ok: false, error: '格式不正確' };
  var name = String(b.name || '').trim().slice(0, 20), tel = String(b.tel || '').trim().slice(0, 60);
  if (!name) return { ok: false, error: '請填主揪的名字' };
  if (tel.replace(/\D/g, '').length < 8) return { ok: false, error: '電話格式不對' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.day || '') || !/^\d{2}:\d{2}$/.test(b.time || '')) return { ok: false, error: '請選取餐日期和時間' };
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(b.deadline || '')) return { ok: false, error: '請選加點截止時間' };
  var now = groupNowStr_();
  if (b.deadline <= now) return { ok: false, error: '截止時間已經過了，請重新選' };
  if (b.deadline > b.day + ' ' + b.time) return { ok: false, error: '截止時間要比取餐時間早' };
  if (overLimit_('gn:' + telDigits_(tel), G_NEW_PER_TEL) || overLimit_('gn:all', G_NEW_ALL)) return { ok: false, error: '剛剛開了好幾團，請稍等幾分鐘再開' };
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = groupSheet_(), gid = groupId_(), key = groupKey_();
    sh.appendRow([gid, new Date(), safe_(name, 20), "'" + tel, "'" + b.day, "'" + b.time, "'" + b.deadline, key, '', '', '[]']);
    return { ok: true, gid: gid, key: key };
  } finally { lock.releaseLock(); }
}

/** 看一團：大家點了什麼。主揪（帶主揪碼）才看得到電話 */
function groupGet(gid, key) {
  var g = groupRow_(gid);
  if (!g) return { ok: false, error: '找不到這個揪團，請跟主揪確認連結' };
  var host = !!key && String(key) === g.v[G.KEY];
  var members = groupMembers_(g).map(function (m) { return { id: m.id, name: m.name, lines: m.lines, at: m.at }; });
  return { ok: true, gid: g.v[G.ID], host: g.v[G.HOST], day: String(g.v[G.DAY]).replace(/\//g, '-'), time: String(g.v[G.TIME]).slice(0, 5),
           deadline: g.v[G.DEADLINE], status: g.v[G.STATUS] || (groupOpen_(g) ? '開團中' : '已截止'), orderNo: g.v[G.ORDER],
           isHost: host, tel: host ? g.v[G.TEL] : '', members: members };
}

function cleanLines_(lines) {
  if (!Array.isArray(lines) || !lines.length) return null;
  if (lines.length > GROUP_MAX_LINES) return null;
  var out = [];
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i] || {}, qty = Math.floor(Number(l.qty) || 0);
    var nm = String(l.name || '').slice(0, 40), opts = String(l.opts || '').slice(0, 120);
    if (!nm || qty < 1 || qty > 30) return null;
    out.push({ name: nm.replace(/[<>]/g, ''), opts: opts.replace(/[<>]/g, ''), qty: qty });
  }
  return out;
}

/** 同事加入（或修改自己點的）：帶 mid + mkey 就是改自己那一筆 */
function groupJoin(b) {
  if (!b || b.website) return { ok: false, error: '格式不正確' };
  var name = String(b.name || '').trim().replace(/[<>]/g, '').slice(0, 20);
  if (!name) return { ok: false, error: '請填您的名字' };
  var lines = cleanLines_(b.lines);
  if (!lines) return { ok: false, error: '飲料內容不正確，請重新整理網頁再點' };
  if (overLimit_('gj:' + String(b.gid).slice(0, 12), G_JOIN_PER_GROUP) || overLimit_('gj:all', G_JOIN_ALL)) return { ok: false, error: '現在太多人在點，請稍等幾分鐘再試' };
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var g = groupRow_(b.gid);
    if (!g) return { ok: false, error: '找不到這個揪團，請跟主揪確認連結' };
    var isHost = b.key && String(b.key) === g.v[G.KEY];
    if (g.v[G.STATUS] === '已送出') return { ok: false, error: '主揪已經送出訂單了，要加點請找主揪' };
    if (g.v[G.STATUS]) return { ok: false, error: '這團已經結束了' };
    if (!isHost && !groupOpen_(g)) return { ok: false, error: '加點時間已經截止，要加點請找主揪' };
    var ms = groupMembers_(g), mine = null;
    if (b.mid) ms.forEach(function (m) { if (m.id === b.mid && (m.key === b.mkey || isHost)) mine = m; });
    if (b.mid && !mine) return { ok: false, error: '找不到您之前點的，請重新整理網頁' };
    if (!mine && ms.length >= GROUP_MAX_PEOPLE) return { ok: false, error: '這團人數已滿，請找主揪' };
    var at = Utilities.formatDate(new Date(), TZ, 'M/d HH:mm');
    if (mine) { mine.name = name; mine.lines = lines; mine.at = at; }
    else { mine = { id: groupKey_().slice(0, 8), key: groupKey_(), name: name, lines: lines, at: at }; ms.push(mine); }
    var json = JSON.stringify(ms);
    if (json.length > 45000) return { ok: false, error: '這團點太多了，請找主揪直接打電話訂購' };
    g.sheet.getRange(g.row, G.MEMBERS + 1).setValue(json);
    return { ok: true, mid: mine.id, mkey: mine.key };
  } finally { lock.releaseLock(); }
}

/** 刪掉一筆：本人（mkey）或主揪（key）都可以 */
function groupDel(b) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var g = groupRow_(b && b.gid);
    if (!g) return { ok: false, error: '找不到這個揪團' };
    if (g.v[G.STATUS]) return { ok: false, error: '這團已經送出或結束了' };
    var isHost = b.key && String(b.key) === g.v[G.KEY];
    var ms = groupMembers_(g), left = ms.filter(function (m) { return !(m.id === b.mid && (isHost || m.key === b.mkey)); });
    if (left.length === ms.length) return { ok: false, error: '找不到這一筆' };
    if (!isHost && !groupOpen_(g)) return { ok: false, error: '加點時間已經截止，要取消請找主揪' };
    g.sheet.getRange(g.row, G.MEMBERS + 1).setValue(JSON.stringify(left));
    return { ok: true };
  } finally { lock.releaseLock(); }
}

/** 主揪取消這團 */
function groupClose(b) {
  var g = groupRow_(b && b.gid);
  if (!g || !b.key || String(b.key) !== g.v[G.KEY]) return { ok: false, error: '只有主揪可以取消' };
  if (g.v[G.STATUS] === '已送出') return { ok: false, error: '已經送出訂單了，要取消請打電話' };
  g.sheet.getRange(g.row, G.STATUS + 1).setValue('已取消');
  return { ok: true };
}

var esc_ = function (x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
var STAFF_CSS = 'body{font:17px/1.6 -apple-system,"PingFang TC","Noto Sans TC",sans-serif;margin:0;padding:20px;color:#222;background:#fff}' +
  'h1{font-size:26px;margin:0 0 4px}.when{font-size:24px;font-weight:700;margin:4px 0}.pre{white-space:pre-wrap;background:#f5f2ea;padding:12px;border-radius:8px;font-size:15px;margin:10px 0}' +
  '.note{background:#f3dfdc;color:#7a231c;font-weight:700;padding:10px 12px;border-radius:8px;margin:8px 0}a{color:#3f5b74}' +
  'button{display:block;width:100%;font:inherit;font-size:20px;padding:15px;border:0;border-radius:10px;margin-top:10px;color:#fff;cursor:pointer}' +
  '.ok{background:#2f6b3a}.no{background:#a33}.done{background:#3f5b74}.ghost{background:#eee;color:#333;font-size:16px;padding:10px}' +
  '.rs .other button{background:#a33;color:#fff;border:0}.other input{display:block;box-sizing:border-box;width:100%;font:inherit;font-size:18px;padding:12px;margin-top:10px;border:1px solid #a33;border-radius:10px}' +
  '.st{font-size:20px;font-weight:700;margin:14px 0 4px}.rs button{background:#fff;color:#a33;border:1px solid #a33;font-size:17px;padding:11px}' +
  '.card{border:1px solid #ddd;border-left:6px solid #bbb;border-radius:8px;padding:10px 12px;margin:12px 0}.card.s0{border-left-color:#c0392b;background:#fdf3f2}' +
  '.card.s1{border-left-color:#2f6b3a}.card.s2{border-left-color:#999;opacity:.6}.card .t{font-size:20px;font-weight:700}.small{font-size:14px;color:#666}' +
  '.row{display:flex;gap:8px}.row button{font-size:16px;padding:10px;margin-top:8px}.tabs a{display:inline-block;margin-right:14px}table{border-collapse:collapse;width:100%}td{padding:4px 0;border-bottom:1px solid #eee}td:last-child{text-align:right;font-weight:700}';

// 「其他原因」用頁面內的輸入框，不用 prompt()：LINE 內建瀏覽器和 Apps Script 的 iframe 會把 prompt() 擋掉，按了沒反應。
var OTHER_REASON_ = '<button onclick="this.style.display=\'none\';var d=this.nextElementSibling;d.style.display=\'block\';d.querySelector(\'input\').focus()">其他原因…</button>' +
  '<div class="other" style="display:none"><input type="text" maxlength="60" placeholder="輸入原因（客人會看到）" enterkeyhint="send" ' +
  'onkeydown="if(event.key===\'Enter\'){event.preventDefault();this.nextElementSibling.click()}">' +
  '<button class="no" onclick="var i=this.previousElementSibling,r=i.value.trim();if(r)go(\'無法接單\',r);else{i.focus();i.placeholder=\'請先輸入原因\'}">送出這個原因</button></div>';

// 注意：Apps Script 的網頁是包在 iframe 裡，頁面裡的連結都要開在最外層（<base target="_top">），
// 不然在 LINE 和手機瀏覽器會出現 ERR_BLOCKED_BY_RESPONSE。
/** 店員在 LINE 點按鈕後看到的頁面 */
function staffPage_(no, key, m) {
  var decline = m === 'no';   // 從 LINE 卡片的「無法接單」進來：直接顯示原因選項
  var sheet = getSheet_(), row = findRow_(sheet, no);
  if (!row || key !== staffKey_(no)) return HtmlService.createHtmlOutput('<p style="font:20px sans-serif;padding:24px">連結不正確或訂單不存在。</p>');
  var v = sheet.getRange(row, 1, 1, NCOL).getDisplayValues()[0];
  var st = String(v[COL_STATUS - 1]).trim(), td = telDigits_(v[6]);
  var html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_top"><style>' + STAFF_CSS + '</style>' +
    '<h1>訂單 ' + esc_(no) + '</h1>' +
    '<div class="when">' + esc_(dayWord_(v[3])) + ' ' + esc_(v[4]) + ' ' + esc_(v[2]) + '</div>' +
    '<div>' + esc_(v[5]) + (v[7] ? '（' + esc_(v[7]) + '）' : '') + '　' + (td ? '<a href="tel:' + td + '">📞 ' + esc_(v[6]) + '</a>' : esc_(v[6])) + '</div>' +
    (v[8] ? '<div>📍 <a target="_blank" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v[8]) + '">' + esc_(v[8]) + '</a>（' + esc_(v[9]) + '）</div>' : '') +
    '<div class="pre">' + esc_(v[10]) + '\n共 ' + esc_(v[11]) + ' 杯　$' + esc_(v[12]) + (v[COL_PROMO - 1] ? '\n' + esc_(v[COL_PROMO - 1]) : '') + '</div>' +
    (v[COL_TAX - 1] ? '<div class="note">🧾 發票統編 ' + esc_(v[COL_TAX - 1]) + '</div>' : '') +
    (v[COL_NOTE - 1] ? '<div class="note">📝 客人備註：' + esc_(v[COL_NOTE - 1]) + '</div>' : '') +
    '<div class="st" id="st">' + (st ? '目前狀態：' + esc_(st) + (v[COL_TIME - 1] ? '（' + esc_(v[COL_TIME - 1]) + '）' : '') + (v[COL_REASON - 1] ? '　' + esc_(v[COL_REASON - 1]) : '') : '還沒有人接單') + '</div>' +
    // 已經處理過的單：按鈕先收起來，避免兩個店員重複按
    // 已接單的單：直接顯示「做好了」，其他按鈕收在「要修改狀態」裡
    (decline ? '<div class="st" style="color:#a33">❌ 無法接單：選一個原因（客人在網站上會看到）</div><div class="rs">' +
      REASONS.map(function (r) { return '<button onclick="go(\'無法接單\',\'' + r + '\')">' + r + '</button>'; }).join('') +
      OTHER_REASON_ + '</div><div id="acts"></div>' :
    (st === '已接單' ? '<button class="done" onclick="this.remove();go(\'已完成\')">🧋 做好了（' + (v[2] === '自取' ? '通知客人可以來取' : '已出發外送') + '）</button>' : '') +
    (st ? '<button class="ghost" id="chg" onclick="this.remove();document.getElementById(\'acts\').style.display=\'block\'">要修改狀態</button>' : '') +
    '<div id="acts" style="display:' + (st ? 'none' : 'block') + '">' +
    (st === '已接單' ? '' : '<button class="ok" onclick="go(\'已接單\')">✅ 接單</button>') +
    '<button class="no" onclick="document.getElementById(\'rs\').style.display=\'block\';this.style.display=\'none\'">❌ 無法接單</button>' +
    '<div class="rs" id="rs" style="display:none"><p class="small">選原因，客人在網站上會看到：</p>' +
    REASONS.map(function (r) { return '<button onclick="go(\'無法接單\',\'' + r + '\')">' + r + '</button>'; }).join('') +
    OTHER_REASON_ + '</div></div>') +
    '<p class="small" style="margin-top:24px"><a href="' + WEB_URL + '?a=today&k=' + todayKey_() + '">📋 看今天全部訂單</a></p>' +
    '<script>function go(s,r){document.getElementById("st").textContent="處理中…";document.getElementById("acts").style.display="none";' +
    'document.querySelectorAll(".rs").forEach(function(e){e.style.display="none"});window.scrollTo(0,0);' +
    'google.script.run.withSuccessHandler(function(m){document.getElementById("st").textContent=m}).staffSet(' +
    JSON.stringify(String(no)) + ',' + JSON.stringify(String(key)) + ',s,r||"")}</script>';
  return HtmlService.createHtmlOutput(html).setTitle('接單 ' + no)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** LINE 卡片上的「接單」「做好了」：按一下就設定好，畫面只顯示結果 */
function quickSet_(no, key, status) {
  var page = function (icon, title, sub) {
    return HtmlService.createHtmlOutput('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_top">' +
      '<div style="font:20px/1.6 -apple-system,\'PingFang TC\',\'Noto Sans TC\',sans-serif;padding:48px 24px;text-align:center;color:#222">' +
      '<div style="font-size:64px">' + icon + '</div><div style="font-size:26px;font-weight:700;margin:8px 0">' + esc_(title) + '</div>' +
      '<div style="color:#555">' + sub + '</div><p style="color:#888;font-size:16px;margin-top:32px">可以關掉這頁，回到 LINE。</p></div>')
      .setTitle(title).addMetaTag('viewport', 'width=device-width, initial-scale=1');
  };
  if (key !== staffKey_(no) || ['已接單', '已完成'].indexOf(status) < 0) return page('⚠️', '連結不正確', '');
  var sheet = getSheet_(), row = findRow_(sheet, no);
  if (!row) return page('⚠️', '找不到訂單 ' + no, '');
  var v = sheet.getRange(row, 1, 1, NCOL).getDisplayValues()[0], cur = String(v[COL_STATUS - 1]).trim();
  var when = esc_(dayWord_(v[3]) + ' ' + v[4] + ' ' + v[2] + '｜' + v[5]);
  if (cur === '已取消') return page('🚫', '客人已經取消這張單', when + '<br>不用做了。');
  if (cur === '無法接單') return page('❌', '這張單已設為無法接單', when + '<br>要改的話，請按卡片上的「📄 看明細」。');
  if (cur === status || (cur === '已完成' && status === '已接單')) return page('✔', no + ' 已經是「' + cur + '」', when + '<br>' + esc_(v[COL_TIME - 1] || ''));
  var msg = staffSet(no, key, status, '');
  var ok = msg.indexOf('✔') === 0;
  return page(ok ? (status === '已完成' ? '🧋' : '✅') : '⚠️', ok ? no + (status === '已完成' ? ' 做好了' : ' 已接單') : msg,
    when + (ok ? '<br>' + (status === '已完成' ? (v[2] === '自取' ? '客人會看到「可以來取囉」。' : '客人會看到「已出發外送」。') : '客人會看到「店家已接單」。飲料做好時，按同一張卡片的「🧋 做好了」。') : ''));
}

/** 店員頁面按下按鈕時呼叫（接單頁和今日訂單頁共用） */
function staffSet(no, key, status, reason) {
  if ((key !== staffKey_(no) && key !== todayKey_()) || STATUSES.indexOf(status) < 0 || status === '已取消') return '連結不正確';
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getSheet_(), row = findRow_(sheet, no);
    if (!row) return '找不到訂單';
    if (String(sheet.getRange(row, COL_STATUS).getDisplayValue()).trim() === '已取消') return '客人已經取消這張單了，不用做。';
    sheet.getRange(row, COL_STATUS, 1, 2).setValues([[status, "'" + Utilities.formatDate(new Date(), TZ, 'M/d HH:mm')]]);
    sheet.getRange(row, COL_REASON).setValue(status === '無法接單' ? safe_(reason, 60) : '');
    return '✔ 已設定為「' + status + '」，客人在網站上會看到。';
  } finally {
    lock.releaseLock();
  }
}

/** 今日訂單：按取餐時間排，可以直接接單／完成；最上面是備料彙總 */
function todayPage_(d, key) {
  if (key !== todayKey_()) return HtmlService.createHtmlOutput('<p style="font:20px sans-serif;padding:24px">連結不正確。</p>');
  var day = /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var list = ordersOn_(day);
  var live = list.filter(function (v) { return ['無法接單', '已取消'].indexOf(String(v[COL_STATUS - 1]).trim()) < 0; });
  var prep = {}, tops = {}, cupsAll = 0, sumAll = 0;
  live.forEach(function (v) {
    cupsAll += Number(v[11]) || 0; sumAll += Number(v[12]) || 0;
    String(v[10]).split('\n').forEach(function (ln) {
      var m = ln.match(/^(.+?) ×(\d+)(?:（(.*?)）)?/); if (!m) return;
      prep[m[1]] = (prep[m[1]] || 0) + Number(m[2]);
      String(m[3] || '').split('／').forEach(function (x) { if (x.charAt(0) === '加') tops[x.slice(1)] = (tops[x.slice(1)] || 0) + Number(m[2]); });
    });
  });
  var table = function (o) { return '<table>' + Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).map(function (k) { return '<tr><td>' + esc_(k) + '</td><td>' + o[k] + '</td></tr>'; }).join('') + '</table>'; };
  var link = function (k, label) { var x = Utilities.formatDate(new Date(Date.now() + k * 864e5), TZ, 'yyyy-MM-dd'); return '<a href="' + WEB_URL + '?a=today&d=' + x + '&k=' + key + '">' + (x === day ? '<b>' + label + '</b>' : label) + '</a>'; };
  var html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_top"><style>' + STAFF_CSS + '</style>' +
    '<div class="tabs">' + link(0, '今天') + link(1, '明天') + link(2, '後天') + '</div>' +
    '<h1>' + esc_(dayWord_(day).replace('⚠️ 預訂 ', '')) + ' 訂單</h1><div class="small">' + live.length + ' 張・' + cupsAll + ' 杯・$' + sumAll + '（不含無法接單、已取消）</div>' +
    (cupsAll ? '<h3>備料</h3>' + table(prep) : '') +
    (Object.keys(tops).length ? '<h3>加料</h3>' + table(tops) : '') +
    '<h3>訂單（按取餐時間）</h3>' + (list.length ? '' : '<p class="small">還沒有訂單。</p>') +
    list.map(function (v) {
      var st = String(v[COL_STATUS - 1]).trim(), cls = !st ? 's0' : st === '已接單' ? 's1' : 's2', no = v[0], td = telDigits_(v[6]);
      return '<div class="card ' + cls + '" id="c' + esc_(no) + '"><div class="t">' + esc_(v[4]) + ' ' + esc_(v[2]) + '　<span class="small">' + esc_(no) + '</span></div>' +
        '<div>' + esc_(v[5]) + '　' + (td ? '<a href="tel:' + td + '">' + esc_(v[6]) + '</a>' : esc_(v[6])) + (v[8] ? '<br>📍 ' + esc_(v[8]) : '') + '</div>' +
        '<div class="pre">' + esc_(v[10]) + '\n共 ' + esc_(v[11]) + ' 杯　$' + esc_(v[12]) + '</div>' +
        (v[COL_TAX - 1] ? '<div class="note">🧾 統編 ' + esc_(v[COL_TAX - 1]) + '</div>' : '') +
        (v[COL_NOTE - 1] ? '<div class="note">📝 ' + esc_(v[COL_NOTE - 1]) + '</div>' : '') +
        '<div class="small" id="s' + esc_(no) + '">' + (st ? esc_(st) + ' ' + esc_(v[COL_TIME - 1]) + (v[COL_REASON - 1] ? '　' + esc_(v[COL_REASON - 1]) : '') : '⚠️ 還沒接單') + '</div>' +
        (st === '已取消' || st === '無法接單' || st === '已完成' ? '' : '<div class="row">' +
          (st ? '' : '<button class="ok" onclick="go(\'' + esc_(no) + '\',\'已接單\')">✅ 接單</button>') +
          '<button class="done" onclick="go(\'' + esc_(no) + '\',\'已完成\')">🧋 做好了</button></div>') + '</div>';
    }).join('') +
    '<p class="small">無法接單請從 LINE 通知的按鈕進去選原因。頁面不會自動更新，按<a href="' + WEB_URL + '?a=today&d=' + day + '&k=' + key + '">重新整理</a>。</p>' +
    '<script>function go(n,s){var e=document.getElementById("s"+n);e.textContent="處理中…";' +
    'google.script.run.withSuccessHandler(function(m){e.textContent=m}).staffSet(n,' + JSON.stringify(key) + ',s,"")}</script>';
  return HtmlService.createHtmlOutput(html).setTitle('今日訂單').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** 某一天的訂單列（按取餐時間排序） */
function ordersOn_(day) {
  var sheet = getSheet_(), last = sheet.getLastRow();
  if (last < 2) return [];
  var first = Math.max(2, last - 499);
  return sheet.getRange(first, 1, last - first + 1, NCOL).getDisplayValues()
    .filter(function (v) { return String(v[3]).replace(/\//g, '-') === day; })
    .sort(function (a, b) { return a[4] < b[4] ? -1 : a[4] > b[4] ? 1 : 0; });
}

/** 排程（每 5 分鐘）：漏單提醒、開店前今日摘要 */
function tick() {
  var now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
  var tz = function (f, d) { return Utilities.formatDate(d || now, TZ, f); };
  var hm = tz('HH:mm'), today = tz('yyyy-MM-dd'), p = PropertiesService.getScriptProperties();
  var toMin = function (t) { var a = String(t).split(':'); return +a[0] * 60 + +a[1]; };
  nowMin = toMin(hm);
  // 1) 今日摘要：開店前 SUMMARY_BEFORE 分鐘之後的第一次排程
  var dow = Number(tz('u')) % 7, open = HOURS[dow];
  if (open && nowMin >= toMin(open) - SUMMARY_BEFORE && nowMin < toMin(open) + 60 && p.getProperty('SUM') !== today) {
    p.setProperty('SUM', today);
    var list = ordersOn_(today).filter(function (v) { return ['無法接單', '已取消'].indexOf(String(v[COL_STATUS - 1]).trim()) < 0; });
    if (list.length) {
      var cups = list.reduce(function (s, v) { return s + (Number(v[11]) || 0); }, 0);
      var waiting = list.filter(function (v) { return !String(v[COL_STATUS - 1]).trim(); }).length;
      pushLine_('☀️ 今天的線上訂單：' + list.length + ' 張，共 ' + cups + ' 杯，最早 ' + list[0][4] + '。' +
        (waiting ? '\n⚠️ 還有 ' + waiting + ' 張沒接單。' : '') + '\n' +
        list.map(function (v) { return v[4] + ' ' + v[2] + '　' + v[5] + '　' + v[11] + ' 杯'; }).join('\n') +
        '\n\n📋 今日訂單：' + WEB_URL + '?a=today&k=' + todayKey_() + quotaLine_());
    }
  }
  // 每小時查一次本月 LINE 用量，快用完時提醒
  var hourKey = today + tz('HH');
  if (p.getProperty('QCHK') !== hourKey) { p.setProperty('QCHK', hourKey); checkQuota_(); }

  // 2) 漏單提醒：下單超過 REMIND_AFTER 分鐘還沒人接，而且取餐時間在 REMIND_WITHIN 分鐘內（每張只提醒一次）
  var sheet = getSheet_(), last = sheet.getLastRow();
  if (last < 2) return;
  var first = Math.max(2, last - 99), rng = sheet.getRange(first, 1, last - first + 1, NCOL);
  var rows = rng.getDisplayValues(), raw = rng.getValues();
  var reminded = (p.getProperty('REMINDED') || '').split(',');
  rows.forEach(function (v, i) {
    var no = String(v[0]), st = String(v[COL_STATUS - 1]).trim();
    if (!no || st || reminded.indexOf(no) >= 0) return;
    var day = String(v[3]).replace(/\//g, '-'), time = String(v[4]).slice(0, 5);
    var placed = raw[i][1] instanceof Date ? raw[i][1].getTime() : 0;
    if (day !== today || !placed || Date.now() - placed < REMIND_AFTER * 60000) return;
    var left = toMin(time) - nowMin;
    if (left > REMIND_WITHIN || left < -30) return;
    reminded.push(no);
    pushLine_('⏰ 訂單 ' + no + ' 還沒人接單！\n今天 ' + time + ' ' + v[2] + '｜' + v[5] + '（還有 ' + Math.max(0, left) + ' 分鐘）\n' +
      '👉 ' + WEB_URL + '?a=staff&no=' + encodeURIComponent(no) + '&k=' + staffKey_(no));
  });
  p.setProperty('REMINDED', reminded.filter(String).slice(-60).join(','));

  // 3) 預訂單提醒：已接單、提早 1 小時以上下的單，取餐前 READY_BEFORE 分鐘推一次「該做了」（每張一次）
  var readied = (p.getProperty('READIED') || '').split(',');
  rows.forEach(function (v, i) {
    var no = String(v[0]), st = String(v[COL_STATUS - 1]).trim();
    if (!no || st !== '已接單' || readied.indexOf(no) >= 0) return;
    var day = String(v[3]).replace(/\//g, '-'), time = String(v[4]).slice(0, 5);
    if (day !== today) return;
    var left = toMin(time) - nowMin, placed = raw[i][1] instanceof Date ? raw[i][1].getTime() : 0;
    if (left > READY_BEFORE || left < -5 || !placed) return;
    if (left + (Date.now() - placed) / 60000 < 60) return;   // 臨時下的單店員剛接，不用再提醒
    readied.push(no);
    var setUrl = WEB_URL + '?a=set&no=' + encodeURIComponent(no) + '&k=' + staffKey_(no) + '&s=' + encodeURIComponent('已完成');
    var text = '🔔 預訂單 ' + no + ' 該做了\n今天 ' + time + ' ' + v[2] + '｜' + v[5] + '（還有 ' + Math.max(0, left) + ' 分鐘）\n' + v[10];
    pushLine_([{ type: 'flex', altText: '🔔 預訂單 ' + no + ' 該做了（' + time + '）', contents: { type: 'bubble', size: 'kilo',
      body: { type: 'box', layout: 'vertical', contents: [{ type: 'text', text: text.slice(0, 1500), wrap: true, size: 'sm' }] },
      footer: { type: 'box', layout: 'vertical', contents: [{ type: 'button', style: 'primary', color: '#3f5b74', action: { type: 'uri', label: '🧋 做好了', uri: setUrl } }] } } }]);
  });
  p.setProperty('READIED', readied.filter(String).slice(-60).join(','));
}

/**
 * 店裡 POS 主機上的「自動列印」小程式每幾秒來問一次：有沒有還沒印的新訂單？
 * 用 POS 專用的列印鑰匙（k，執行 printLink 取得），和「今日訂單」的鑰匙分開：POS 電腦上的鑰匙只能拿來印單。
 * 只給已經有人按「接單」、還沒印過、取餐日是今天以後的訂單（預訂單在接單當下就印，POS 關機時接的單開機後補印）。
 */
var PRINT_WITHIN_HOURS = 12;
function printQueue_(key) {
  if (String(key || '') !== printKey_()) return { ok: false, error: '鑰匙不對' };
  var sheet = getSheet_(), last = sheet.getLastRow();
  if (last < 2) return { ok: true, orders: [] };
  var first = Math.max(2, last - 99), rng = sheet.getRange(first, 1, last - first + 1, NCOL);
  var rows = rng.getDisplayValues(), raw = rng.getValues(), out = [];
  var today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  rows.forEach(function (v, i) {
    var placed = raw[i][1] instanceof Date ? raw[i][1].getTime() : 0;
    if (!v[0] || String(v[COL_PRINTED - 1]).trim() || !placed) return;
    // 取餐日是今天或之後的單都要印（預訂單、隔天才接的單、晚上 POS 關機時接的單，開機後都會補印）；
    // 取餐日已經過了的舊單只看最近 12 小時，避免第一次裝好時把舊單全部印出來
    var day = String(v[3]).replace(/\//g, '-');
    if (day < today && Date.now() - placed > PRINT_WITHIN_HOURS * 3600000) return;
    if (['已接單', '已完成'].indexOf(String(v[COL_STATUS - 1]).trim()) < 0) return;   // 店員按了「接單」才印
    out.push({ orderNo: v[0], placed: v[1], mode: v[2], day: v[3], time: v[4], name: v[5], tel: v[6], company: v[7], addr: v[8],
               dist: v[9], items: v[10], cups: v[11], total: v[12], note: v[COL_NOTE - 1], promo: v[COL_PROMO - 1], taxId: v[COL_TAX - 1] });
  });
  return { ok: true, orders: out.slice(0, 20) };
}

/** 小程式印好之後回報，「列印」欄寫上時間，就不會再印第二次 */
function markPrinted_(key, no) {
  if (String(key || '') !== printKey_()) return { ok: false, error: '鑰匙不對' };
  var sheet = getSheet_(), row = findRow_(sheet, no);
  if (!row) return { ok: false, error: '找不到訂單' };
  sheet.getRange(row, COL_PRINTED).setValue(Utilities.formatDate(new Date(), TZ, 'MM/dd HH:mm:ss'));
  return { ok: true };
}

/**
 * 第一次貼上這版時，在編輯器選 setup 按執行一次：
 * 補欄位名稱、「處理狀態」改下拉選單並加顏色、裝每 5 分鐘的排程
 */
function setup() {
  var sh = getSheet_(), rows = Math.max(1000, sh.getMaxRows()) - 1;
  sh.getRange(1, 1, 1, NCOL).setValues([HEADERS]).setFontWeight('bold');
  var stRange = sh.getRange(2, COL_STATUS, rows, 1);
  stRange.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(false).build());
  // 顏色：還沒接單＝淡紅（有訂單編號的列才上色），已接單＝綠，已完成／已取消／無法接單＝灰
  var rng = sh.getRange(2, 1, rows, NCOL);
  var rules = sh.getConditionalFormatRules().filter(function (r) { return String(r.getRanges()[0].getA1Notation()).indexOf('A2') !== 0; });
  var col = String.fromCharCode(64 + COL_STATUS);
  rules.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND($A2<>"",$' + col + '2="")').setBackground('#fbe3e0').setRanges([rng]).build());
  rules.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$' + col + '2="已接單"').setBackground('#e3efe3').setRanges([rng]).build());
  rules.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=OR($' + col + '2="已完成",$' + col + '2="已取消",$' + col + '2="無法接單")').setFontColor('#999999').setRanges([rng]).build());
  sh.setConditionalFormatRules(rules);
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'tick') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(5).create();
  Logger.log('完成：處理狀態下拉選單、顏色、每 5 分鐘排程都設定好了。今日訂單頁：' + WEB_URL + '?a=today&k=' + todayKey_());
}

/**
 * 推播到 LINE；text 可以是文字，或 LINE 訊息物件的陣列。
 * LINE 沒設定或送不出去（例如本月免費額度用完）→ 改寄 Email，內容是 mailText（沒給就用訊息文字）；mailText 給 false 就不寄。
 * 回傳 'line'、'email'，或 ''（都失敗；訂單照樣存進試算表）
 */
function pushLine_(text, mailText) {
  var p = PropertiesService.getScriptProperties();
  var token = p.getProperty('LINE_TOKEN');
  var to = (p.getProperty('NOTIFY_TO') || '').split(',').map(function (s) { return s.trim(); }).filter(String);
  var messages = Array.isArray(text) ? text : [{ type: 'text', text: String(text).slice(0, 4900) }];
  var ok = false, why = !token || !to.length ? 'LINE 還沒設定好（LINE_TOKEN / NOTIFY_TO）' : '';
  if (!why) to.forEach(function (id) {
    try {
      var res = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        headers: { Authorization: 'Bearer ' + token },
        payload: JSON.stringify({ to: id, messages: messages })
      });
      var code = res.getResponseCode();
      if (code === 200) ok = true;
      else {
        console.error('LINE push ' + code + ' ' + res.getContentText());
        why = code === 429 ? '本月 LINE 免費通知額度用完了（或傳太快）' : code === 401 ? 'LINE_TOKEN 失效' : 'LINE 回應錯誤 ' + code;
      }
    } catch (e) { console.error(e); why = 'LINE 連線失敗'; }
  });
  if (ok) return 'line';
  if (mailText === false) return '';
  var body = mailText || messages.map(function (m) { return m.text || m.altText || ''; }).join('\n\n');
  return sendMail_(body.split('\n')[0], body + '\n\n──────\n這封信是因為 LINE 通知沒送出去：' + why + '。') ? 'email' : '';
}

/** 寄 Email 給店長（NOTIFY_EMAIL，沒填就寄給部署這個程式的帳號）。成功回傳 true */
function sendMail_(subject, body) {
  try {
    var to = PropertiesService.getScriptProperties().getProperty('NOTIFY_EMAIL') || Session.getEffectiveUser().getEmail();
    if (!to) return false;
    MailApp.sendEmail(to, String(subject).slice(0, 200), body);
    return true;
  } catch (e) { console.error('Email 失敗 ' + e); return false; }
}

/** 本月 LINE 用量：{ used, limit }；沒有上限的方案 limit 是 0；查不到回傳 null */
function lineQuota_() {
  var token = PropertiesService.getScriptProperties().getProperty('LINE_TOKEN');
  if (!token) return null;
  try {
    var get = function (path) {
      var r = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/' + path, { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token } });
      return r.getResponseCode() === 200 ? JSON.parse(r.getContentText()) : null;
    };
    var q = get('quota'), c = get('quota/consumption');
    if (!q || !c) return null;
    return { used: Number(c.totalUsage) || 0, limit: q.type === 'limited' ? Number(q.value) || 0 : 0 };
  } catch (e) { console.error(e); return null; }
}

/** 本月用量到 80%、100% 各提醒一次（LINE ＋ Email） */
function checkQuota_() {
  var q = lineQuota_();
  if (!q || !q.limit) return;
  var level = q.used >= q.limit ? 100 : q.used >= q.limit * 0.8 ? 80 : 0;
  if (!level) return;
  var p = PropertiesService.getScriptProperties(), month = Utilities.formatDate(new Date(), TZ, 'yyyy-MM');
  if (p.getProperty('QWARN' + level) === month) return;
  p.setProperty('QWARN' + level, month);
  var text = level === 100
    ? '🚨 本月 LINE 免費通知已經用完（' + q.used + ' / ' + q.limit + ' 則）。\n下個月 1 號以前，新的線上訂單會改寄 Email，請記得看信箱。\n要繼續用 LINE 收通知，可以到 LINE Official Account Manager 升級方案。'
    : '⚠️ 本月 LINE 免費通知已用 ' + q.used + ' / ' + q.limit + ' 則，剩 ' + (q.limit - q.used) + ' 則。\n用完後新的線上訂單會改寄 Email，不會漏單，但請記得看信箱。';
  pushLine_(text, false);
  sendMail_(text.split('\n')[0], text);
}

/**
 * 所有 POST 都進這裡：
 * - 網站送出的訂單（type: 'order'）
 * - （選填）LINE Webhook：把官方帳號拉進店裡的 LINE 群組後，在群組裡打「綁定 暗號」，
 *   通知就會改送到這個群組，店員都看得到。
 */
function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: '格式不正確' }); }
  if (body.type === 'order') {
    try { return json_(submitOrder(body)); }
    catch (err) { console.error(err); return json_({ ok: false, error: '系統忙碌中' }); }
  }
  if (GROUP_ACTIONS[body.type]) {
    try { return json_(GROUP_ACTIONS[body.type](body)); }
    catch (err) { console.error(err); return json_({ ok: false, error: '系統忙碌中' }); }
  }
  try {
    var p = PropertiesService.getScriptProperties();
    var code = p.getProperty('BIND_CODE');
    // 綁定只接受：夠長、不是說明裡的範例的暗號；只能綁「群組」；機器人真的在那個群組裡。綁完暗號就作廢（只能用一次）
    if (!code || code.length < 12 || code === 'shennong-2026') return ContentService.createTextOutput('OK');
    (body.events || []).forEach(function (ev) {
      if (ev.type !== 'message' || !ev.message || ev.message.type !== 'text' || !ev.source) return;
      if (String(ev.message.text).trim() !== '綁定 ' + code) return;
      if (ev.source.type !== 'group' || !ev.source.groupId) { reply_(ev.replyToken, '只能在店裡的 LINE 群組裡綁定。'); return; }
      if (!botInGroup_(ev.source.groupId)) return;          // 假冒的 LINE 訊息：機器人根本不在這個群組
      var old = p.getProperty('NOTIFY_TO') || '';
      if (old && old !== ev.source.groupId)
        pushLine_('⚠️ 線上訂單通知已改傳到另一個 LINE 群組。\n如果不是你們改的，請馬上到 Apps Script 的指令碼屬性檢查 NOTIFY_TO，並執行 changeKeys。');
      p.setProperty('NOTIFY_TO', ev.source.groupId);
      p.deleteProperty('BIND_CODE');
      reply_(ev.replyToken, '綁定完成，之後的線上訂單會傳到這裡。（暗號已作廢，要再綁定請重新設定 BIND_CODE）');
    });
  } catch (err) { console.error(err); }
  return ContentService.createTextOutput('OK');
}

/** 機器人是不是真的在這個群組裡（用 LINE 官方 API 查，假冒的 webhook 過不了） */
function botInGroup_(groupId) {
  try {
    var r = UrlFetchApp.fetch('https://api.line.me/v2/bot/group/' + encodeURIComponent(groupId) + '/summary', {
      muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + PropertiesService.getScriptProperties().getProperty('LINE_TOKEN') } });
    return r.getResponseCode() === 200;
  } catch (e) { return false; }
}

function reply_(replyToken, text) {
  UrlFetchApp.fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + PropertiesService.getScriptProperties().getProperty('LINE_TOKEN') },
    payload: JSON.stringify({ replyToken: replyToken, messages: [{ type: 'text', text: text }] })
  });
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  } else if (sh.getRange(1, NCOL).getValue() !== HEADERS[NCOL - 1]) {
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');  // 舊表補上新欄位名稱
  }
  return sh;
}

/** 設定完在編輯器裡按「執行」跑這個，店長的 LINE 應該會收到一則測試訊息 */
function testLine() {
  var ok = pushLine_('✅ 線上訂購通知測試：設定成功', false);
  var q = lineQuota_();
  Logger.log((ok ? '成功，請看 LINE' : '失敗，請檢查 LINE_TOKEN 和 NOTIFY_TO') + (q ? '。本月已用 ' + q.used + (q.limit ? ' / ' + q.limit : '') + ' 則' : ''));
}

/** 換鑰匙：舊的「今日訂單」連結、POS 列印鑰匙立刻失效（每張訂單卡片上的接單按鈕不受影響） */
function changeKeys() {
  var p = PropertiesService.getScriptProperties();
  p.setProperty('KEY_VER', String((Number(p.getProperty('KEY_VER')) || 0) + 1));
  Logger.log('已換鑰匙。\n新的今日訂單連結：' + WEB_URL + '?a=today&k=' + todayKey_() +
    '\nPOS 列印鑰匙（貼到 設定.json 的 "鑰匙"）：' + printKey_());
}

/** 查目前的 POS 列印鑰匙和連結 */
function printLink() {
  Logger.log('POS 列印鑰匙（貼到 設定.json 的 "鑰匙"）：' + printKey_() +
    '\n或第一次安裝時貼這個連結：' + WEB_URL + '?a=today&k=' + printKey_());
}

/** 這版第一次貼上時跑這個：授權寄信，並寄一封測試信（LINE 送不出去時，訂單會寄到這個信箱） */
function testEmail() {
  var ok = sendMail_('✅ 線上訂購 Email 備援測試', '收到這封信，表示 LINE 送不出去時，訂單會改寄到這個信箱。');
  Logger.log(ok ? '成功，請看信箱' : '失敗，請檢查 NOTIFY_EMAIL');
}

/** 今日摘要最後一行：本月 LINE 用量 */
function quotaLine_() {
  var q = lineQuota_();
  return q && q.limit ? '\n📊 本月 LINE 通知已用 ' + q.used + ' / ' + q.limit + ' 則' : '';
}

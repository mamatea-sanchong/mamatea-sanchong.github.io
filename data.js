/* =====================================================================
   紅茶媽媽 三重神農店：網站內容
   要改菜單、價格、公告、營業時間，只要改這個檔案。
   ===================================================================== */
// 雙杯 99 可以選的品項（招牌特調 8 款＋奶蓋 7 款），改這裡兩段雙杯 99 都會一起改
var PAIR99 = ['黃金柳橙綠','蘋果紅茶','蘋果青茶','蜂蜜凍檸檬青茶','甘蔗青茶','檸檬愛玉','檸檬愛玉紅茶','冬瓜檸檬愛玉','奶蓋紅玉紅茶','奶蓋蜜香紅茶','奶蓋阿薩姆紅茶','奶蓋四季青茶','奶蓋茉香綠茶','奶蓋金萱茶','奶蓋蕎麥茶'];

window.SITE = {
  storeName: '紅茶媽媽',
  branch: '三重神農店',
  tagline: ['安靜的街上', '一杯原葉茶'],   // 首頁直書的兩行字
  // 英文版（網站右上角切換 EN 時顯示）
  storeNameEn: 'Ma Ma Tea',
  branchEn: 'Sanchong Shennong',
  taglineEn: ['On a quiet street,', 'a cup of real tea'],
  introEn: 'A quiet stretch of Wuguwang N. St. that the crowds haven\'t found yet. Grab a cup on your way by — or if you\'re busy, we\'ll bring it to you.',
  addressEn: 'No. 19, Ln. 45, Wuguwang N. St., Sanchong Dist., New Taipei City',
  intro: '五谷王北街上，還沒被熱鬧找到的一段。路過的時候帶一杯走，忙的時候，我們送過去。',
  address: '新北市三重區五谷王北街45巷19號',
  mapUrl: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('新北市三重區五谷王北街45巷19號'),
  phone: '0987-590818',
  lineId: '',            // LINE ID（選填，例：@123abcde），會顯示在「門市資訊」
  lineUrl: 'https://line.me/ti/p/uGeUBwjvyV',           // LINE 加好友連結（例：https://lin.ee/xxxx 或 https://line.me/R/ti/p/@123abcde）。填了，首頁、門市資訊、訂單完成頁就會出現「LINE 聯繫我們」

  // 訂單送到哪裡：Google Apps Script 部署後的網址（…/exec）。空白＝預覽模式，訂單不會送出
  // 暫停線上訂購：填開放日期，這天以前網站只能看菜單、查訂單，不能下單；到了這天自動開放。
  // 要馬上開放就改成 ''；要延後就改日期。
  orderingOpensOn: '',
  // 揪團：菜單下面的「開一團」。要關掉改成 false（已經開的團連結還是能用）
  groupOrder: true,
  // 暫停外送：true＝網站只能選到店自取；要恢復外送改成 false
  deliveryOff: false,

  orderEndpoint: 'https://script.google.com/macros/s/AKfycbzk2CTeRzCQkpwKTYddIx7swi7cGdcXuW6FDVyTdTAJFWwbbKmS1uHj9znbSvXQ5G1c/exec',

  // 公告：最新的放最上面，最多顯示 4 則
  // 日期還沒到的公告不會顯示，到了當天自動出現（活動公告都排在開始前 3 天）
  news: [
    { date: '2027-02-01', until: '2027-02-10', text: '春節公休 2/4（四）–2/10（三），2/11（四）恢復營業。祝大家新年快樂。',
      en: 'Closed Feb 4–10 for the Lunar New Year. Back on Feb 11 (Thu). Happy New Year!' },
    { date: '2027-01-28', until: '2027-02-03', text: '2/3（三）是年前最後營業日，2/4–2/10 春節公休，2/11（四）恢復營業。',
      en: 'Feb 3 (Wed) is our last day before the Lunar New Year break. Closed Feb 4–10, back on Feb 11 (Thu).' },
    { date: '2027-01-15', until: '2027-01-29', text: '1/18 起雙杯 99 恢復。1/18–1/29 尾牙、拜拜、團購：前一天 18:00 前預購滿 10 杯，整筆 85 折，全品項可混搭。',
      en: '2 drinks for $99 is back from Jan 18. Jan 18–29: order 10+ cups of anything by 6 PM the day before for 15% off the whole order.' },
    // 1/4 公休：1/2 起只剩這一行（1/1 那行過期就不顯示）
    { date: '2027-01-02', until: '2027-01-04', text: '1/4（一）公休一天，線上訂購同步暫停，1/5（二）起照常營業。造成不便，敬請見諒。',
      en: "We're closed Mon, Jan 4, and online ordering will be paused that day. We reopen Tue, Jan 5. Sorry for any inconvenience." },
    { date: '2027-01-01', until: '2027-01-16', text: '開店一週年，謝謝您。1/5（二）–1/16 週年慶，原茶買一送一：原茶全品項任搭，買幾杯送幾杯，送價低的那杯。這兩週雙杯 99 暫停，1/18 恢復。',
      en: 'We turn one — thank you! Jan 5 (Tue)–16: pure tea buy one get one free, mix any pure teas, no limit (the cheaper cup is free). 2 drinks for $99 pauses these two weeks and returns Jan 18.' },
    { date: '2026-12-28', until: '2026-12-28', text: '今天 12/28（一）臨時公休一天，暫停線上訂購，造成您的不便請見諒。12/29（二）照常營業，也可以先預訂之後的日子。',
      en: 'We are unexpectedly closed today (Mon, Dec 28), so online ordering is paused for today. Sorry for the inconvenience. Open as usual on Dec 29 (Tue), and you can still pre-order for later days.' },
    // 1/1 和 1/4 公休合成一則；\n 是換行
    { date: '2026-12-29', until: '2027-01-01', text: '1/1（五）元旦公休一天，1/2（六）照常營業。\n1/4（一）公休一天，線上訂購同步暫停，1/5（二）起照常營業。\n造成不便，敬請見諒。',
      en: "Closed on Jan 1 (Fri). Open as usual on Jan 2.\nWe're also closed Mon, Jan 4, and online ordering will be paused that day. We reopen Tue, Jan 5.\nSorry for any inconvenience." },
    { date: '2026-12-18', until: '2027-01-02', text: '12/21 起每天都有雙杯 99：招牌特調、奶蓋系列任選兩杯 99 元，可混搭，加料另計（原茶、奶茶、鮮奶茶不適用）。週一四第二杯半價 12/19 結束。',
      en: 'From Dec 21, every day: any 2 specialty or milk foam teas for $99, mix and match, toppings extra (not for pure tea, milk tea or fresh milk tea). Mon & Thu 2nd-cup-half-price ends Dec 19.' },
    { date: '2026-11-24', until: '2026-12-19', text: '週一、四第二杯半價（11/26–12/19）：可混搭、不限杯數，同一筆訂單裡最便宜的一半杯數半價。',
      en: 'Mon & Thu, 2nd cup half price (Nov 26–Dec 19): mix and match, no limit — the cheapest half of the cups in your order are half price.' },
    { date: '2026-11-23', text: '網站外送開放：2 公里內滿 $250 外送。週一到週五外送到 14:30，週六照營業時間；其他時間請提前來電 0987-590818 安排。',
      en: 'Delivery is now available online: $250 minimum within 2 km. Mon–Fri until 14:30, Saturday during regular hours. For other times, please call 0987-590818.' },
    { date: '2026-11-19', text: '開放線上訂購：到店自取可以在網站上下單。',
      en: 'Online ordering is open for pickup.' },
    { date: '2026-11-12', text: '前一天 18:00 前預購滿 10 杯，整筆打 9 折。',
      en: 'Order 10+ cups by 6 PM the day before and get 10% off the whole order.' },
  ],

  // 營業時間：0=週日 … 6=週六，沒寫的那天公休
  hours: {1:['11:00','14:00'],2:['11:00','19:00'],3:['11:00','19:00'],4:['11:00','14:00'],5:['11:00','19:00'],6:['12:00','18:00']},
  // 特定日期的營業時間（蓋過上面的 hours、staffUntil、deliveryLatest）：
  //   hours 營業時間；staffUntil 最晚取餐時段（沒寫＝打烊時間）；deliveryLatest 外送最晚送達（沒寫＝照平常那天的設定）
  specialHours: {
    '2026-12-31': { hours: ['11:00','18:00'], deliveryLatest: '17:00' },   // 12/31（四）延長營業到 18:00，外送到 17:00
  },
  leadMinutes: 40,       // 當天訂單至少提前幾分鐘
  leadMinutesByMode: {},  // 個別方式另外設定，例：{ '自取': 60 }；沒寫的方式用 leadMinutes
  firstSlotAfterOpen: {1:0, 2:0, 3:0, 4:0, 5:0, 6:0},  // 開店後幾分鐘開始有取餐時段（0=週日…6=週六）；沒寫的那天＝30 分鐘。週一到五 11:00、週六 12:00 就能取
  sameDayCutoff: {},     // 當天的單最晚幾點前要下，例：{1:'13:00', 4:'13:00'}。沒寫的那天＝取餐時間要比現在晚 leadMinutes 分鐘
  staffUntil: {1:'14:30', 4:'14:30'},  // 店員在店裡到幾點（沒寫的那天＝打烊時間）。網站最晚的取餐／外送時段就到這裡；之後下的單，網站會告訴客人「開店後確認」
  promoLeadDays: 3,      // 活動開始前幾天，首頁先出現預告卡（公告的上架日在 news 的 date 設定）
  daysAhead: 6,          // 可以預訂幾天後
  deliveryLatest: {1:'14:30', 2:'14:30', 3:'14:30', 4:'14:30', 5:'14:30'},  // 外送最晚送達時間（0=週日…6=週六）；週一到五只到 14:30，週六照營業時間
  deliveryLatestNote: '週一到週五外送只到 14:30，其他時間請提前來電安排；週六照營業時間外送。',
  deliveryLatestNoteEn: 'Mon–Fri, delivery runs until 14:30 only — for other times, please call ahead. Saturday deliveries follow regular hours.',
  groupLatest: '14:30',  // 團購／下午茶最晚送達時間
  delivery: { baseKm: 2, baseMin: 250, stepPerKm: 100, maxKm: 4 }, // 2 公里內滿 250，每多 1 公里低消 +100；超過 maxKm 不設低消，建議來電確認
  // 公休日：網站不能選這些天取貨／外送。單一天寫日期；連續幾天寫 { start, end }，end 空著表示「還沒決定哪天開工」
  closed: [
    '2026-12-28',   // 臨時公休
    '2027-01-01',
    '2027-01-04',   // 臨時公休
    { start: '2027-02-04', end: '2027-02-10' },   // 春節公休，2/11 恢復營業
  ],

  // 付款方式：顯示在訂單、確認畫面和完成頁
  // 自取和外送共用 payment 這一句；paymentDelivery 留空，外送就顯示同一句
  payment: '取餐或外送送達時付款。收現金，門市取餐也可用 LINE Pay、悠遊付（TWQR）。',
  paymentEn: 'Pay at pickup or on delivery. We accept cash, plus LINE Pay and Easy Wallet (TWQR) for in-store pickup.',
  paymentDelivery: '',
  paymentDeliveryEn: '',

  preorder: { cups: 10, cutoff: '18:00', rate: 0.9 },              // 前一天 18:00 前預購滿 10 杯打 9 折

  // 促銷活動：日期到了自動上架、過期自動下架。整筆優惠（第二杯半價、滿額折、優惠碼、預購 9 折）擇一，自動選最划算的
  //   second-half 第二杯半價（N 杯裡最便宜的一半杯數半價，例：4 杯 → 最便宜的 2 杯半價；單數杯多的那杯原價）
  //   bogo        買一送一（每兩杯，較便宜的那杯免費）
  //               second-half 和 bogo 都可加 cat: '原茶' 限定品類、max: 5 每單最多幾杯
  //   item-price  指定品項特價，例：items: {'紅玉鮮奶茶': 60}；或整類折價，例：cat: '鮮奶茶', off: 10
  //   pair-price  任選兩杯合計固定價，例：price: 99, items: [...]（價格以飲料原價計，加料另外算；單數多的那杯原價）
  //               hideEnd: 1 首頁卡片不顯示結束日
  //   spend-off   滿額折，例：min: 500, off: 50
  //   preorder    指定期間預購折扣改成別的折數，例：rate: 0.85（以取貨日計算）
  //   code        優惠碼，例：code: 'FACTORY', rate: 0.95（不會顯示在首頁）
  //   days 可限定星期幾（0=週日），start / end 是開始和結束日期（含當天）
  promos: [
    { title: '週一、週四 第二杯半價', type: 'second-half', days: [1, 4], start: '2026-11-26', end: '2026-12-19',
      note: '可混搭，不限杯數：同一筆訂單裡最便宜的一半杯數半價（例：4 杯，最便宜的 2 杯半價）。',
      en: { title: 'Mon & Thu: 2nd cup half price', note: 'Mix and match, no limit: the cheapest half of the cups in your order are half price (e.g. 4 cups → the 2 cheapest are half price).' } },
    { title: '鮮奶茶雙週 每杯折 10 元', type: 'item-price', cat: '鮮奶茶', off: 10, start: '2026-10-28', end: '2026-11-10',
      note: '鮮奶茶全品項，紅玉鮮奶茶 60、桂妃鮮奶茶 55。',
      en: { title: 'Fresh milk tea: $10 off each', note: 'All fresh milk teas.' } },
    // 12/21 起：雙杯 99 是常態價（取代週一四第二杯半價）。1/5–1/16 週年慶期間暫停（1/4 公休），改原茶買一送一，1/18 恢復
    { title: '雙杯 99', type: 'pair-price', price: 99, start: '2026-12-21', end: '2027-01-02',
      items: PAIR99,
      note: '招牌特調（黃金柳橙綠、蘋果紅茶、蘋果青茶、蜂蜜凍檸檬青茶、甘蔗青茶、檸檬愛玉、檸檬愛玉紅茶、冬瓜檸檬愛玉）、奶蓋系列（7 款）任選兩杯 99 元，可混搭，加料另計。',
      en: { title: '2 drinks for $99', note: 'Any 2 of our signature specialty teas (Orange Green Tea, Apple Black/Oolong, Honey Jelly Lemon Oolong, Sugarcane Oolong, Lemon Aiyu, Lemon Black Tea Aiyu, Winter Melon Lemon Aiyu) or milk foam teas for $99. Mix and match; toppings extra.' } },
    { title: '週年慶｜原茶買一送一', type: 'bogo', cat: '原茶', start: '2027-01-05', end: '2027-01-16',
      note: '開店一週年，謝謝您。原茶全品項任搭，買幾杯送幾杯，送價格較低的那杯。',
      en: { title: 'Anniversary: Pure tea, buy one get one free', note: 'We turn one — thank you! Mix any pure teas, no limit. In every two cups, the cheaper one is free.' } },
    { title: '雙杯 99', type: 'pair-price', price: 99, start: '2027-01-18', end: '2027-02-03', hideEnd: 1,  // 暫定先跑到 2/3（春節前最後營業日），春節後要繼續就把 end 改掉
      items: PAIR99,
      note: '招牌特調（黃金柳橙綠、蘋果紅茶、蘋果青茶、蜂蜜凍檸檬青茶、甘蔗青茶、檸檬愛玉、檸檬愛玉紅茶、冬瓜檸檬愛玉）、奶蓋系列（7 款）任選兩杯 99 元，可混搭，加料另計。',
      en: { title: '2 drinks for $99', note: 'Any 2 of our signature specialty teas (Orange Green Tea, Apple Black/Oolong, Honey Jelly Lemon Oolong, Sugarcane Oolong, Lemon Aiyu, Lemon Black Tea Aiyu, Winter Melon Lemon Aiyu) or milk foam teas for $99. Mix and match; toppings extra.' } },
    { title: '1/18–1/29 預購 10 杯 85 折', type: 'preorder', rate: 0.85, start: '2027-01-18', end: '2027-01-29',
      note: '尾牙、拜拜、團購：前一天 18:00 前預購滿 10 杯，整筆 85 折（平常 9 折），全品項可混搭。',
      en: { title: 'Jan 18–29: Pre-order 10+ cups, 15% off', note: 'Order 10+ cups of anything by 6 PM the day before: 15% off the whole order (usually 10%).' } }
  ],

  // 英文名稱對照：新增品項時，在這裡加一行英文名（沒加的會顯示中文）
  en: {
    '原茶':'Pure Tea', '特調茶':'Specialty Tea', '鮮奶茶':'Fresh Milk Tea', '奶茶':'Milk Tea', '奶蓋':'Milk Foam Tea',
    '日月潭紅玉紅茶':'Sun Moon Lake Ruby Black Tea', '魚池阿薩姆紅茶':'Yuchi Assam Black Tea', '蜜香紅茶':'Honey-Scent Black Tea',
    '四季青春茶':'Four Seasons Oolong', '茉香綠茶':'Jasmine Green Tea', '阿里山金萱茶':'Alishan Jin Xuan Oolong',
    '黃金蕎麥茶':'Golden Buckwheat Tea', '古早味冬瓜茶':'Classic Winter Melon Tea',
    '黃金柳橙綠':'Orange Green Tea', '蘋果紅茶':'Apple Black Tea', '蘋果青茶':'Apple Oolong',
    '檸檬愛玉紅茶':'Lemon Black Tea with Aiyu Jelly', '冬瓜檸檬愛玉':'Winter Melon Lemon with Aiyu Jelly', '蜂蜜凍檸檬青茶':'Lemon Oolong with Honey Jelly',
    '檸檬愛玉':'Lemon Aiyu Jelly', '甘蔗青茶':'Sugarcane Oolong', '梅子醋青茶':'Plum Vinegar Oolong',
    '百香果綠茶':'Passion Fruit Green Tea', '冰梅茉香綠茶':'Plum Jasmine Green Tea', '檸檬紅茶':'Lemon Black Tea',
    '冬瓜檸檬':'Winter Melon Lemonade', '多多綠茶':'Yakult Green Tea', '翡翠檸檬':'Lemon Jade Green Tea', '冬瓜青茶':'Winter Melon Oolong',
    '黑糖珍珠鮮奶':'Brown Sugar Boba Fresh Milk', '仙草凍鮮奶':'Grass Jelly Fresh Milk', '紅玉鮮奶茶':'Ruby Black Tea Fresh Milk Tea',
    '錫蘭鮮奶茶':'Ceylon Fresh Milk Tea', '桂妃鮮奶茶':'Osmanthus Oolong Fresh Milk Tea', '格雷伯爵鮮奶茶':'Earl Grey Fresh Milk Tea',
    '碳焙烏龍鮮奶茶':'Roasted Oolong Fresh Milk Tea', '阿薩姆鮮奶茶':'Assam Fresh Milk Tea', '茉香綠鮮奶茶':'Jasmine Green Fresh Milk Tea',
    '冬瓜鮮奶茶':'Winter Melon Fresh Milk', '黃金蕎麥鮮奶茶':'Buckwheat Fresh Milk Tea',
    '紅玉奶茶':'Ruby Black Milk Tea', '錫蘭奶茶':'Ceylon Milk Tea', '碳焙烏龍奶茶':'Roasted Oolong Milk Tea',
    '格雷伯爵奶茶':'Earl Grey Milk Tea', '阿薩姆奶茶':'Assam Milk Tea', '茉香綠奶茶':'Jasmine Green Milk Tea', '蜜香奶茶':'Honey-Scent Milk Tea',
    '奶蓋紅玉紅茶':'Ruby Black Tea with Milk Foam', '奶蓋蜜香紅茶':'Honey-Scent Black Tea with Milk Foam', '奶蓋阿薩姆紅茶':'Assam Black Tea with Milk Foam',
    '奶蓋四季青茶':'Four Seasons Oolong with Milk Foam', '奶蓋茉香綠茶':'Jasmine Green Tea with Milk Foam', '奶蓋金萱茶':'Jin Xuan Oolong with Milk Foam',
    '奶蓋蕎麥茶':'Buckwheat Tea with Milk Foam',
    '正常糖':'Regular sugar', '八分糖':'80% sugar', '半糖':'Half sugar', '微糖':'Light sugar', '無糖':'No sugar', '固定甜度':'Fixed sweetness',
    '正常冰':'Regular ice', '少冰':'Less ice', '微冰':'Light ice', '去冰':'No ice', '溫':'Warm',
    '愛玉':'Aiyu jelly', '布丁':'Pudding', '仙草凍':'Grass jelly', '蜂蜜凍':'Honey jelly', '寒天黑糖':'Brown sugar agar', '珍珠':'Boba', '椰果':'Nata de coco'
  },

  // 飲料介紹：點品項時顯示在名稱下面（初稿，請店長改成自己的說法；不想顯示的刪掉那一行）
  desc: {
    '日月潭紅玉紅茶': '台茶18號，帶淡淡肉桂和薄荷香，招牌。',
    '魚池阿薩姆紅茶': '茶味厚實，帶麥芽香，配甜度剛好。',
    '蜜香紅茶': '帶自然的蜂蜜果香，不加蜜也甜潤。',
    '四季青春茶': '清爽花香的烏龍，順口不苦澀。',
    '茉香綠茶': '茉莉花窨的綠茶，清香解膩。',
    '阿里山金萱茶': '高山金萱，帶淡淡奶香。',
    '黃金蕎麥茶': '烘焙穀物香，無咖啡因，晚上也能喝。',
    '古早味冬瓜茶': '古早味冬瓜茶，甜度固定。',
    '黃金柳橙綠': '新鮮柳橙加綠茶，酸甜清爽。',
    '蘋果紅茶': '蘋果果香配紅茶，甜度固定。',
    '蘋果青茶': '蘋果果香配青茶，甜度固定。',
    '檸檬愛玉紅茶': '檸檬紅茶加愛玉，酸甜消暑。',
    '冬瓜檸檬愛玉': '冬瓜茶加檸檬和愛玉，甜度固定。',
    '蜂蜜凍檸檬青茶': '檸檬青茶加 Q 彈蜂蜜凍。',
    '檸檬愛玉': '檸檬汁加愛玉，不含茶。',
    '甘蔗青茶': '甘蔗汁的自然甜，配清爽青茶。',
    '梅子醋青茶': '梅子醋的酸香，開胃解膩，甜度固定。',
    '百香果綠茶': '百香果果肉加綠茶，酸甜有籽。',
    '冰梅茉香綠茶': '冰梅的鹹甜，配茉莉綠茶。',
    '檸檬紅茶': '經典檸檬紅茶。',
    '冬瓜檸檬': '冬瓜茶加檸檬，不含茶，甜度固定。',
    '多多綠茶': '養樂多加綠茶，酸甜好入口。',
    '翡翠檸檬': '檸檬綠茶，清爽解渴。',
    '冬瓜青茶': '冬瓜茶加青茶，古早味。',
    '黑糖珍珠鮮奶': '黑糖珍珠加鮮奶，不含茶，甜度固定。',
    '仙草凍鮮奶': '仙草凍加鮮奶，不含茶。',
    '紅玉鮮奶茶': '紅玉紅茶加鮮奶，茶香最濃的一杯。',
    '錫蘭鮮奶茶': '錫蘭紅茶加鮮奶，順口經典。',
    '桂妃鮮奶茶': '桂花烏龍加鮮奶，帶淡淡花香。',
    '格雷伯爵鮮奶茶': '佛手柑香的伯爵茶加鮮奶。',
    '碳焙烏龍鮮奶茶': '炭焙烏龍的焙火香，配鮮奶。',
    '阿薩姆鮮奶茶': '阿薩姆紅茶加鮮奶，茶味厚實。',
    '茉香綠鮮奶茶': '茉莉綠茶加鮮奶，清香不膩。',
    '冬瓜鮮奶茶': '冬瓜茶加鮮奶，甜度固定。',
    '黃金蕎麥鮮奶茶': '蕎麥茶加鮮奶，穀物香，無咖啡因。',
    '奶蓋紅玉紅茶': '紅玉紅茶上面一層鹹甜奶蓋。',
    '奶蓋金萱茶': '金萱烏龍上面一層鹹甜奶蓋。'
  },
  // 飲料照片（選填）：把照片放進網站的 photos 資料夾，再寫一行，例：'紅玉鮮奶茶': 'photos/hongyu-milk.jpg'
  photos: {},

  sugar: ['正常糖','八分糖','半糖','微糖','無糖'],
  ice:   ['正常冰','少冰','微冰','去冰','溫'],
  toppings: [ {name:'愛玉',price:15}, {name:'仙草凍',price:15}, {name:'蜂蜜凍',price:15},
              {name:'寒天黑糖',price:15}, {name:'珍珠',price:10}, {name:'椰果',price:10} ],
  sizes: ['L'],
  // 菜單：price 依 sizes 順序填。hot = 招牌推薦，fixed = 固定甜度（不能調糖）
  menu: [
    {cat:'原茶', items:[
      {name:'日月潭紅玉紅茶', price:[45], hot:1}, {name:'魚池阿薩姆紅茶', price:[40]}, {name:'蜜香紅茶', price:[40]},
      {name:'四季青春茶', price:[35]}, {name:'茉香綠茶', price:[35]}, {name:'阿里山金萱茶', price:[35]},
      {name:'黃金蕎麥茶', price:[35]}, {name:'古早味冬瓜茶', price:[35], fixed:1}
    ]},
    {cat:'特調茶', items:[
      {name:'黃金柳橙綠', price:[60], hot:1}, {name:'蘋果紅茶', price:[55], hot:1, fixed:1}, {name:'蘋果青茶', price:[55], hot:1, fixed:1},
      {name:'檸檬愛玉紅茶', price:[60]}, {name:'冬瓜檸檬愛玉', price:[60], fixed:1}, {name:'蜂蜜凍檸檬青茶', price:[55]},
      {name:'檸檬愛玉', price:[55]}, {name:'甘蔗青茶', price:[55]}, {name:'梅子醋青茶', price:[50], fixed:1},
      {name:'百香果綠茶', price:[50]}, {name:'冰梅茉香綠茶', price:[50]}, {name:'檸檬紅茶', price:[50]},
      {name:'冬瓜檸檬', price:[50], fixed:1}, {name:'多多綠茶', price:[50]}, {name:'翡翠檸檬', price:[50], hot:1},
      {name:'冬瓜青茶', price:[50]}
    ]},
    {cat:'鮮奶茶', items:[
      {name:'黑糖珍珠鮮奶', price:[75], fixed:1}, {name:'仙草凍鮮奶', price:[75]}, {name:'紅玉鮮奶茶', price:[70], hot:1},
      {name:'錫蘭鮮奶茶', price:[65]}, {name:'桂妃鮮奶茶', price:[65], hot:1}, {name:'格雷伯爵鮮奶茶', price:[65]},
      {name:'碳焙烏龍鮮奶茶', price:[65]}, {name:'阿薩姆鮮奶茶', price:[65]}, {name:'茉香綠鮮奶茶', price:[65]},
      {name:'冬瓜鮮奶茶', price:[65], fixed:1}, {name:'黃金蕎麥鮮奶茶', price:[65]}
    ]},
    {cat:'奶茶', items:[
      {name:'紅玉奶茶', price:[60]}, {name:'錫蘭奶茶', price:[55]}, {name:'碳焙烏龍奶茶', price:[55], hot:1},
      {name:'格雷伯爵奶茶', price:[55]}, {name:'阿薩姆奶茶', price:[55]}, {name:'茉香綠奶茶', price:[55]}, {name:'蜜香奶茶', price:[55]}
    ]},
    {cat:'奶蓋', items:[
      {name:'奶蓋紅玉紅茶', price:[65], hot:1}, {name:'奶蓋蜜香紅茶', price:[60]}, {name:'奶蓋阿薩姆紅茶', price:[60]},
      {name:'奶蓋四季青茶', price:[55]}, {name:'奶蓋茉香綠茶', price:[55]}, {name:'奶蓋金萱茶', price:[55], hot:1},
      {name:'奶蓋蕎麥茶', price:[55]}
    ]}
  ]
};

# 給 Claude 的專案規則

- **中英文要同步**：網站每次更新，英文版一定要一起更新。
  - `index.html` 裡顯示給客人看的字都用 `T('中文', 'English')`，不要只寫中文。
  - `data.js` 新增公告（news）要有 `en`，新增活動（promos）要有 `en: { title, note }`，新品項要在 `en` 對照表加英文名。
  - `Code.gs` 回傳的新錯誤訊息，要在 `index.html` 的 `SRV_EN` 加英文。
  - 上線前用英文模式（`?lang=en`）把改到的畫面看一遍，確認沒有漏掉的中文。
- 活動公告在開始前 3 天上架（`promoLeadDays`）。

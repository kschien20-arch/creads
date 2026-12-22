# Creads

滑起來像 Threads，但每一則都是知識。可以裝在手機桌面，沒網路也能滑。

- 內建 344 則貼文：電磁、電路、電子、工數、線代、機率、訊號系統、英文、邏輯與話術、心理、經濟、科學、歷史、藝術、書的精華
- 下拉刷新：讀中央社、科技新報、泛科學的最新標題，寫成「新聞的前因」，附原文連結；再加幾則新觀念
- 知識地圖：八百多個觀念，看過的會亮起來，還沒寫的可以現場寫
- 追問、投票題、可以動手玩的實驗、遺忘曲線複習、跨領域的相關貼文

## 放上線

1. 到 [Vercel](https://vercel.com/new) 選這個 repo，按 Import。Framework 選 Other，其他不用改。
2. 在 Environment Variables 加上：

   | 名稱 | 要不要 | 內容 |
   |---|---|---|
   | `GEMINI_API_KEY` | 要 | [Google AI Studio](https://aistudio.google.com/apikey) 的 key |
   | `CREADS_PASS` | 建議 | 自己取一組通行碼。沒設的話，知道網址的人都能用掉你的免費額度 |
   | `GEMINI_MODEL` | 不用 | 想固定用某個模型時才填 |

3. 按 Deploy。
4. iPhone 用 Safari 打開網址，按分享，選「加入主畫面」。

沒有 key 也能滑內建的貼文，只是不能追問和寫新的。連不上時，到 app 左上角的設定按「測試」，會寫出原因。

## 檔案

- `js/app.js` 主程式，`js/plays.js` 小實驗，`js/accounts.js` 帳號
- `data/` 貼文、主題清單和跨領域連結。新增一批：放一個 `data/日期.json`，再把日期加進 `data/index.json`
- `api/feed.js` 寫新貼文，`api/chat.js` 追問，`api/status.js` 連線測試
- `sw.js` 離線功能。改了程式要把裡面的 `V` 換一個字

公式用 [KaTeX](https://katex.org/)（MIT 授權，在 `vendor/katex`）。

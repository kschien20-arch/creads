# Creads

滑起來像 Threads，但每一則都是知識。可以裝在手機桌面，沒網路也能滑。

- **一直有新的**：下拉就當場寫新的，寫好一則出現一則。也可以把整批寫好的貼文放進 `data/`，照排好的時間分散出現
- **帳號會一直增加**：書、領域和你自己加的主題都是帳號。每則貼文會帶出下一個可以寫的觀念，所以不會用完
- **連到外面**：12 家媒體的最新文章、維基百科的重要條目，寫之前先查，連結附在貼文下面
- **像 Threads 一樣用**：為你推薦、追蹤中、推薦追蹤、其他帳號的回覆、釘選動態、搜尋任何東西都能追蹤
- **研究所**：電磁、電路、電子、工數、線代、機率、訊號系統和英文，照順序出現，看過的會用遺忘曲線再考你

## 放上線

1. 到 [Vercel](https://vercel.com/new) 選這個 repo，按 Import。Framework 選 Other，其他不用改。
2. 在 Environment Variables 加上：

   | 名稱 | 要不要 | 內容 |
   |---|---|---|
   | `GEMINI_API_KEY` | 要 | [Google AI Studio](https://aistudio.google.com/apikey) 的 key，免費 |
   | `ANTHROPIC_API_KEY` | 可以不用 | [Claude Console](https://platform.claude.com/) 的 key，按用量計費。有這把就先用 Claude Opus 5.6，額度用完會自動換回 Gemini |
   | `CREADS_PASS` | 建議 | 自己取一組通行碼。沒設的話，知道網址的人都能用掉你的額度 |
   | `CLAUDE_MODEL`、`GEMINI_MODEL` | 不用 | 想固定用某個模型時才填 |

   想讓每天的新貼文照你的喜好寫，再到 Storage 建一個 **Private** 的 Blob，連到這個專案。追蹤、按讚、少看和提問會加密後存在那裡，要設了 `CREADS_PASS` 才會開始。

3. 按 Deploy。之後再改環境變數，要到 Deployments 按一次 Redeploy。
4. iPhone 用 Safari 打開網址，按分享，選「加入主畫面」。

連不上時，到 app 左上角的設定按「測試」，會寫出原因。

## 檔案

- `js/app.js` 主程式，`js/plays.js` 小實驗，`js/accounts.js` 一開始就有的帳號
- `data/日期.json` 每一批貼文，可以自己帶新帳號（`topics`）。`data/open.json` 還沒開張的領域和書單
- `api/_ai.js` 選模型，`api/_news.js` 媒體來源，`api/_wiki.js` 維基百科
- `api/feed.js` 寫新貼文，`api/chat.js` 追問和其他帳號的回覆，`api/today.js` 今天的文章，`api/status.js` 連線測試，`api/me.js` 喜好
- `tools/batch.mjs` 新增一批貼文用：`list` 看今天該寫幾則和寫過什麼，`find 詞` 找重複，`add 檔案` 檢查格式並放進 `data/`
- `sw.js` 離線功能。改了程式要把裡面的 `V` 換一個字，只加貼文不用

公式用 [KaTeX](https://katex.org/)（MIT 授權，在 `vendor/katex`）。維基百科的內容依 CC BY-SA 授權，貼文用自己的話寫，並附條目連結。

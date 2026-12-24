# En Learn

每天 9 篇分級英文新聞（初、中、高級各 3 篇：醫療護理、科技科學、生活文化），附翻譯、10 題多益式測驗、可點擊的單字解析與單字本。

網站：https://tkuhcobs.github.io/en-learn/

純靜態網站，由 GitHub Pages 直接提供，沒有打包步驟。

## 目錄

| 路徑 | 內容 |
| --- | --- |
| `content/日期/難度-主題.json` | 每篇文章的原稿：段落、翻譯、題目、句中意思 |
| `content/lexicon.txt` | 共用字典：詞性、釋義、例句 |
| `data/` | `npm run build` 產生的檔案，網站只讀這裡，請勿手改 |
| `js/`、`css/`、`index.html` | 網站 |
| `firestore.rules` | 單字本雲端資料的存取規則 |

## 指令

```
npm install
npm run missing   # 列出字典缺少的字、需要補的句中意思
npm run build     # 檢查內容，全部合格才輸出 data/
npm test
python3 -m http.server   # 在本機預覽
```

每日更新的完整流程寫在 [CLAUDE.md](CLAUDE.md)。

## 登入同步

在 `js/config.js` 填入 Firebase 網頁設定即可啟用 Google 登入。設為 `null` 時單字只存在瀏覽器。資料放在 Firestore 的 `users/{uid}`，每個帳號只能讀寫自己的那一份。

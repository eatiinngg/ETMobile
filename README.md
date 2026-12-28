# ETMobile
app of some good function for iphone


## 每日一頁（`diary/`）

一天一頁的生活紀錄：工作、想法、生活、AI 聊天，都可以附照片。

- `diary/index.html` 是完整程式，沒有建置步驟，發布成 Claude Artifact 使用。
- 需要的 capabilities：`db`（`entries` 僅擁有者可讀寫）、`assets`、`sample`、`downloads`、`ui`。
- 照片在手機上先縮到最長邊 640px、JPEG 品質 0.4 才上傳，設定在 `PHOTO`。
- `entries/<id>`：`{day:"YYYY-MM-DD", at:毫秒, kind:"work|idea|life|ai", text, photos:[{id,w,h}]}`

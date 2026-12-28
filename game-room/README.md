# 遊戲房

開一間房，朋友各用自己的手機瀏覽器（iPhone、Android 都可以）加入，不用安裝或登入。房主在房間裡選遊戲，分數照遊戲分開累計。

| 遊戲 | 資料夾 | 狀態 |
|---|---|---|
| 大老二 | `big-two/` | 可以玩，2 到 4 人 |
| 爆炸貓 | `kittens/` | 可以玩，2 到 5 人 |

- `index.html`：首頁、房間、結算
- `net.js`：連線。兩個公開 MQTT 中繼站（EMQX、HiveMQ）同時使用，內容以 ECDH + AES-GCM 加密
- `room.js`：房間。開房的手機是裁判，保管整副牌
- 規則測試：`node game-room/big-two/test.js`、`node game-room/kittens/test.js`

整個資料夾是靜態網頁，放到任何 HTTPS 網頁空間就能用。

## 新增一款遊戲

開一個資料夾，在 `index.html` 載入它的檔案，並登記 `Games.代號 = {...}`：

| 欄位 | 用途 |
|---|---|
| `id` `name` `min` `max` | 代號、名稱、人數 |
| `deal(人數, random)` | 回傳新牌局 `g`。要能轉成 JSON，並有 `g.step`，局面每變一次就加 1 |
| `act(g, 座位, 動作, random)` | 檢查並套用動作，成功回傳 `null`，失敗回傳原因且不能改到 `g`。動作來自網路，不能信任 |
| `view(g, 座位)` | 這個座位看得到的資料，不能包含別人的手牌。要有 `turn` 和 `winner` |
| `waiting(g)` | 現在要等哪些座位 |
| `bot(view, random, 座位)` | 電腦玩家的動作，離線代打也用它 |
| `over(g)` `gain(g)` | 結束了沒、每人這局得幾分 |
| `window(g)` `expire(g, random)` | 選用。需要限時等待時回傳毫秒數；時間到時結算 |
| `ui` | 畫面：`update` `table` `actions` `rules`，`detail`（結算補充）和 `drawn`（畫面換新後）選用，參考 `big-two/ui.js`。沒有 `ui` 的遊戲在房間裡顯示「製作中」 |

## 限制

- 房主的手機要開著遊戲畫面，切走時牌局會暫停，回來後繼續。
- 公開中繼站免費但不保證服務。
- 其他玩家離線 45 秒後，輪到他時由電腦代打，回來後可接手。

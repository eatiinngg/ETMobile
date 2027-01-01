# 遊戲房

開一間房，朋友各用自己的手機瀏覽器（iPhone、Android 都可以）加入，不用安裝或登入。房主在房間裡選遊戲，分數照遊戲分開累計。

| 遊戲 | 資料夾 | 狀態 |
|---|---|---|
| 大老二 | `big-two/` | 可以玩，2 到 4 人 |
| 撿紅點 | `redpoint/` | 可以玩，2 到 4 人 |
| 10 點半、21 點、百家樂 | `casino/` | 可以玩，1 到 6 人，電腦當莊，一桌打 5、10 或 20 局 |
| 梭哈 | `showhand/` | 可以玩，2 到 5 人，玩家互相對賭，一桌打 5、10 或 20 局 |
| 31 點 | `thirtyone/` | 可以玩，2 到 6 人，每人三枚籌碼，打到剩一個人 |
| 爆炸貓 | `kittens/` | 可以玩，2 到 5 人 |
| 修仙冒險 | `quest/` | 可以玩，1 到 4 人合作，可存檔續玩 |
| 胡鬧咖啡廳 | `cafe/` | 可以玩，2 到 4 人 |
| 過年紅包保衛戰 | `envelope/` | 可以玩，4 到 7 人，房主先設定人數 |
| BANG! | `bang/` | 可以玩，4 到 7 人，房主先設定人數 |

- `index.html`：首頁、房間、結算
- `net.js`：連線。兩個公開 MQTT 中繼站（EMQX、HiveMQ）同時使用，內容以 ECDH + AES-GCM 加密
- `room.js`：房間。開房的手機是裁判，保管整副牌
- `stage.js`、`stage.css`：出牌演出、輪到誰的標示和一行紀錄，紅包保衛戰、BANG! 和胡鬧咖啡廳共用。每種事件演多久在 `stage.js` 開頭的 `MS`；規則檔設 `paced: true` 時，電腦會等演完才出下一步
- 規則測試：`node game-room/big-two/test.js`、`node game-room/kittens/test.js`、`node game-room/quest/test.js`、`node game-room/envelope/test.js`、`node game-room/bang/test.js`、`node game-room/dice-test.js`、`node game-room/casino/test.js`、`node game-room/showhand/test.js`、`node game-room/thirtyone/test.js`、`node game-room/cafe/test.js`
- `dice.js`：3D 骰子，任何遊戲都能用。`Dice.create(canvas).roll([{ sides, value, color, ink }])`，點數由呼叫的人決定，停下後不再重畫
- `cards.js`、`cards.css`：撲克牌共用的洗牌、牌面、進場動畫和倒數條

整個資料夾是靜態網頁，放到任何 HTTPS 網頁空間就能用。

## 新增一款遊戲

開一個資料夾，在 `index.html` 載入它的檔案，並登記 `Games.代號 = {...}`：

| 欄位 | 用途 |
|---|---|
| `id` `name` `min` `max` | 代號、名稱、人數 |
| `poker` | 選用。`true` 代表撲克牌遊戲，選遊戲和看規則時排在「撲克牌」清單，沒有的排在「其他遊戲」 |
| `deal(人數, random, 玩家, 設定)` | 玩家是 `[{ name, bot }]`。回傳新牌局 `g`。要能轉成 JSON，並有 `g.step`，局面每變一次就加 1 |
| `act(g, 座位, 動作, random)` | 檢查並套用動作，成功回傳 `null`，失敗回傳原因且不能改到 `g`。動作來自網路，不能信任 |
| `view(g, 座位)` | 這個座位看得到的資料，不能包含別人的手牌。要有 `turn` 和 `winner` |
| `waiting(g)` | 現在要等哪些座位 |
| `bot(view, random, 座位)` | 電腦玩家的動作，離線代打也用它 |
| `over(g)` `gain(g)` | 結束了沒、每人這局得幾分 |
| `window(g)` `expire(g, random)` | 選用。需要限時等待時回傳毫秒數；時間到時結算 |
| `load(存檔, 人數, random, 玩家)` | 選用。從存檔接回牌局，讀不出來回傳 `null`。畫面用 `context.start(存檔)` 呼叫 |
| `options(設定, 目前人數)` | 選用。房間設定，回傳整理過的合法設定，會放進 `v.opts` 和 `deal`。有 `seats` 時要剛好這麼多人才能開始。畫面用 `context.set({...})` 修改 |
| `ui` | 畫面：`update` `table` `actions` `rules`，`start`（開始按鈕的字）、`hint`（房主提示）、`lobby`（房間裡的補充內容）、`over`（自訂結算）、`again`（自訂結算也要有「再來一局」）、`detail`（結算補充）和 `drawn`（畫面換新後）選用，參考 `big-two/ui.js`。`quiet: true` 代表輪到自己時不震動。沒有 `ui` 的遊戲在房間裡顯示「製作中」 |

## 限制

- 房主的手機要開著遊戲畫面，切走時牌局會暫停，回來後繼續。
- 公開中繼站免費但不保證服務。
- GitHub Pages 的檔案會在手機上暫存 10 分鐘。`index.html` 打開時會比對網站的更新時間，有新版就重新下載並重新整理，不用自己改版本號。
- 其他玩家離線 45 秒後，輪到他時由電腦代打，回來後可接手。

## 撿紅點

- 計分、每人張數和停頓時間在 `redpoint/rules.js` 開頭，改完執行 `node game-room/redpoint/test.js`。全部 240 分，標準分是 240 除以人數。

## 10 點半、21 點、百家樂

- `casino/table.js` 管下注、籌碼、換局和倒數，各遊戲的檔案只寫發牌、比牌和賠率。起始籌碼、下注單位和秒數在 `table.js` 開頭。
- 籌碼只是計分，不涉及真錢。真人離線時不會替他下注，已經下的注由電腦打完。
- 改規則或賠率後執行 `node game-room/casino/test.js 100000`，會列出平均每下注 100 的輸贏。10 點半的莊家停在 6 點（`STOP`），是照這個結果選的。

## 梭哈

- `showhand/rules.js` 開頭是底注、每次最多加多少、每輪最多加幾次和秒數。起始籌碼、下注單位、局數和電腦當莊的三款共用，在 `casino/table.js`；房間設定和結算表也共用 `casino/ui.js`。
- 8 到 A 共 28 張。葫蘆大於同花，A 不能當順子的最小張，花色黑桃、紅心、方塊、梅花，所以不會平手。
- 籌碼不夠跟的人可以全押，結算時照押的多寡分層，只贏得到和他一樣多的部分。
- 電腦用自己看得到的牌模擬剩下的牌，估計勝算後決定跟不跟。真人離線或逾時不替他加錢：不用付就過，要付就蓋牌。
- 改完執行 `node game-room/showhand/test.js 1000`。

## 31 點

- `thirtyone/rules.js` 開頭是籌碼數、三條的點數和秒數。三種變體（三條 30.5、跳過、換整副）由房主在房間裡開關，預設只開三條。
- 從棄牌堆拿的牌不能馬上丟回去，不然就等於跳過。會讓剩下的人一起歸零的局不扣籌碼，重打。
- 真人離線或逾時會替他換牌，但不替他敲桌。真人都淘汰後，可以直接看結果。
- 電腦敢敲桌的點數在 `nerve`。拖超過 12 輪一定敲，因為大家可能卡在同一花色的同分，誰都不會再進步。
- 改完執行 `node game-room/thirtyone/test.js 1000`，會列出各人數的平均局數。

## 修仙冒險

- `quest/story.js` 是劇情，`quest/rules.js` 是規則。要改劇情或加場景只動 `story.js`，欄位說明在檔案開頭，改完跑測試會檢查連結和難度。
- 存檔放在每位玩家手機的瀏覽器裡：進行中的留 5 份，完成的留 10 份。清除瀏覽器資料就會消失。

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode. 規則經過大量簡化和修改。

## 胡鬧咖啡廳

- 朋友間自用的非官方版本，圖是自己畫的，沒有使用原版的圖和說明文字。
- `cafe/rules.js` 開頭的 `BOARD`（4×4 原料格）照英文規則書的圖。`DRINKS` 是訂單配方和張數，共 80 張：20 種裡 14 種配方在規則書的圖上看得到，標「擬」的 6 種和所有張數是自己排的。
- 開局訂單張數在 `FIRST`、`OTHERS`：起始玩家 1 號格 2 張、2 號格 1 張，其他人各 1 張。
- 原料和加速標記不限總數，一杯最多 4 份（配方最多就 4 份）。
- 改完執行 `node game-room/cafe/test.js 100`，會列出電腦對戰的回合數、得分、負評和先手勝率。

## 過年紅包保衛戰

- 每種牌在 4、5、6、7 人局的張數寫在 `envelope/rules.js` 開頭的 `CARDS`，身份人數在 `SETUP`，倒數秒數是 `TIMER_MS`。
- 規則對齊 BANG! 基本版：22 種牌、16 個角色、花色判定。牌量照人數縮放（57、69、80、93 張），花色由 `deck()` 平均分配，和實體牌不同。
- 牌分兩類，由 `CARDS` 的 `gear` 決定：可裝備（藍底、藍色粗框）和用完就丟（橘底、金色細框）。裝備照原作不限總數，同名不能重複，射程類只留一張。
- 改完牌量執行 `node game-room/envelope/test.js 1000`，會列出電腦對戰時各陣營的勝率和局長。電腦玩法簡單，勝率只適合拿來比較改前改後。
- 卡圖在 `envelope/img/`，用 Gemini 生成。換圖時牌、身份、牌背用 288×288，`s-` 開頭的小圖示用 96×96，都是 WebP。角色是 `c-代號`（288）和 `s-c-代號`（96）。
- 角色和能力在 `CHARS`。改能力後執行 `node game-room/envelope/balance.js 人數 局數`，會列出各角色和同身份平均的勝率差。

## BANG!

- 基本版規則：4 到 7 人的身分編制、16 個角色、80 張牌。每張牌的花色和點數寫在 `bang/rules.js` 的 `CARDS`，角色在 `CHARS`。
- 朋友間自用的非官方版本，沒有使用原版的圖和說明文字。牌和角色目前只有文字，還沒有圖。
- 和實體牌不同的地方：啤酒桶自動判定；幸運的路克自動用比較好的判定牌；格林機關槍和印地安人由大家同時回應，再照順序扣生命。
- 執行 `node game-room/bang/test.js 1000` 會列出電腦對戰時各陣營的勝率。

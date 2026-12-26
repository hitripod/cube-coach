# 方塊教練 · Cube Coach

用手機或電腦相機掃描 3×3 魔術方塊，再跟著箭頭和 3D 動畫一步步還原。不用註冊，所有步驟免費開放。

**[開啟線上教學](https://hitripod.github.io/cube-coach/)** · [怎麼掃描](#怎麼掃描) · [本機執行](#本機執行) · [回報問題](https://github.com/hitripod/cube-coach/issues)

| 開啟相機 | 同時追蹤兩面 | 核對與修色 | 跟著動畫轉 |
| :---: | :---: | :---: | :---: |
| <img src="docs/images/home.png" width="200" alt="方塊教練首頁和相機按鈕"> | <img src="docs/images/joint.png" width="200" alt="翻轉時分別框出黃色面和藍色面"> | <img src="docs/images/correction.png" width="200" alt="選取九格中的一格，再從六色中修正"> | <img src="docs/images/teach.png" width="200" alt="上層往左轉半圈的箭頭、立體動畫和轉動前後對照"> |

以上為網站實際畫面，相機輸入使用合成方塊。真實環境的辨識效果會受光線、反光與手指遮擋影響。

## 怎麼掃描

準備標準配色的 3×3 方塊，讓光線均勻照在方塊上。每一面的名稱取決於正中央那一格。

1. **白色中心朝鏡頭，藍色中心朝上。** 允許相機權限，讓整個面入鏡。拿穩後會自動記錄，不用按快門。
2. **握緊三層，整顆一起翻。** 以螢幕上的方向為準。每翻 90° 停一下，讓相鄰兩面在換面途中短暫同時入鏡。綠框標出上一面，藍框標出新面。
3. **掃完一輪，核對六面。** 點縮圖可以旋轉紀錄、修改單格或重掃該面。遇到不合法的盤面或方向無法確定時，先檢查提示的面，其餘紀錄會保留。
4. **綠色中心朝鏡頭，白色中心朝上。** 按「確認，開始解方塊」，從這一步起才依箭頭轉動指定的單層。可以拖曳 3D 模型看其他角度，也可以暫停、重播或對照轉動前後的色格。

| 掃描順序 | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- |
| 整顆怎麼翻 | 起始 | 往左 | 往左 | 往下 | 往左 | 往左 |
| 朝鏡頭 | 白 | 紅 | 黃 | 藍 | 橘 | 綠 |
| 朝上 | 藍 | 藍 | 藍 | 白 | 白 | 白 |

> 相機看不到背層，對稱圖樣也可能有多種拿法。轉動前先對照中心色和「正面轉前」圖。按「上一步」只會回看示範，已經轉過的實體方塊需要自己反轉。

## 隱私

- 影像在瀏覽器內取樣、辨色與追蹤。應用程式不錄影、不上傳相機畫面，也不要求麥克風權限。
- 求解在裝置上的 Web Worker 執行，沒有帳號、分析追蹤碼或遠端求解服務。載入網站時仍會向 GitHub Pages 下載網頁和程式檔。
- 按相機畫面右上角的關閉鍵即可停止相機並回首頁。重新載入會清除本次進度。
- 公開回報問題時，請附裝置型號、瀏覽器、光線和重現步驟。若需截圖，請只保留方塊區域，避免露出人臉、住址、通知或其他個人資訊。

## 本機執行

使用 Node.js 24 和 pnpm 9.15.4。

```sh
git clone https://github.com/hitripod/cube-coach.git
cd cube-coach
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev --host 127.0.0.1
```

開啟終端顯示的網址。相機需要 HTTPS 或本機的 localhost、127.0.0.1。用手機測試時，請直接使用上方的 HTTPS 線上教學。若拒絕過相機權限，請到瀏覽器的網站權限重新允許。

### 測試與建置

```sh
pnpm lint
pnpm test
pnpm build
pnpm preview
```

[掃描測試](checks/scan.mjs) 用 cubejs 產生 100 組隨機方塊，比對 54 格重建結果和 500 次相鄰面朝向。[追蹤測試](checks/tracking.mjs) 檢查 25 幀合成換面畫面和方塊離開鏡頭時的行為。這些測試沒有量測真機辨識率。

### 部署到 GitHub Pages

1. 在自己的 GitHub repo 開啟 **Settings → Pages**，將 **Source** 選為 **GitHub Actions**。
2. 推送到 `main`，或在 **Actions → GitHub Pages** 手動執行 [部署流程](.github/workflows/pages.yml)。
3. 等待檢查和建置通過，再從部署紀錄開啟 HTTPS 網址。流程只發布 `dist/`，不需要另設 API 金鑰。

也可以直接將 `dist/` 的內容部署到其他 HTTPS 靜態主機。請保留 `assets/` 目錄，並允許同源 Web Worker。

## 程式導覽

| 模組 | 用途 |
| --- | --- |
| [相機與畫面](src/main.tsx) | React、TypeScript、相機權限、掃描和教學進度 |
| [視覺追蹤](src/vision.ts) · [外框](src/square.ts) · [辨色](src/color.ts) | 尋找色格、投影取樣、辨識共同邊、依中心色校正 |
| [空間映射](src/scan.ts) · [盤面](src/cube.ts) | 換算朝向、驗證角塊與邊塊、找出可能掃錯的位置 |
| [求解器](src/solver.ts) | 使用 cubejs 的 Kociemba 兩階段法計算步驟 |
| [立體示範](src/Demo.tsx) · [空間旋轉](src/space.ts) | 依實際盤面示範換面及單層旋轉 |

第三方套件的授權聲明見 [THIRD_PARTY_LICENSES.txt](public/THIRD_PARTY_LICENSES.txt)。

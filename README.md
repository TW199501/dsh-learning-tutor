# 學習問答小老師（DeepSeek Harness 外掛）

在 DSH 新增一個名為 **學習問答小老師** 的智能體預設，服務對象是小學、國中、高中、大學的學生。它會先給一句話答案，再用生活比喻、逐步理由、常見錯誤與小練習講解；需要時上網查證；講完後用按鈕確認理解，並把每次弄懂的主題整理成 Markdown 筆記。

- 套件名稱：`dsh-learning-tutor`。
- 隨附三個工具：`get_current_time`（本機時間）、`find_note`（找舊筆記）、`save_note`（存筆記，含格式自檢與版本管理）。
- 搭配 DSH 內建的 `web_search`／`web_fetch`、`ask_user_question`（選項按鈕）與 `subagent`（存檔前跑審查員）。
- 筆記是純 Markdown，存在筆記本根目錄的 `學習問答/`；未偵測到 Notebook 時退回 `notesDir`，再退回目前工作區。
- 存檔前先由子代理審查：格式問題靜默修正；事實或清楚度不足才主動告知學生。
- 沒有相依套件、沒有建置步驟、沒有安裝腳本；工具只能在選用本預設的會話中看到。

## 安裝

### 方式 A：桌面版圖形介面（推薦，不需要命令列）

1. 開啟桌面版，點左側欄的 **外掛**。
2. 按右上角的 **新增外掛**，選擇 **安裝第三方外掛**。
3. 在「包名或地址」欄位填入來源：
   - **GitHub**：貼上 `https://github.com/TW199501/dsh-learning-tutor`。
   - **本機目錄**：貼上 clone 下來的目錄絕對路徑，例如 `/Users/you/dsh-learning-tutor`（link 安裝，改檔即生效）。
4. 按 **安裝**，等待變成「已安裝」。
5. 安裝完成後外掛通常會自動啟用；若顯示未啟用，切換到 **啟用**。

### 方式 B：命令列

```sh
dsh plugin --profile desktop add github:TW199501/dsh-learning-tutor
```

本機目錄：

```sh
dsh plugin --profile desktop add /absolute/path/to/dsh-learning-tutor
```

### 方式 C：打包成 tarball

```sh
pnpm pack            # 產生 dsh-learning-tutor-1.1.0.tgz
dsh plugin --profile desktop add ./dsh-learning-tutor-1.1.0.tgz
```

本套件沒有 `prepare`／`build` 腳本，不需要允許任何建置腳本。

## 使用

1. 開一個**新對話**，在智能體選單選 **學習問答小老師**。
2. 直接問問題。它會依年級調整用語與深度，需要查證時先上網：
   - **觀念題**依「一句話答案 → 白話理解 → 為什麼要這樣做 → 常見錯誤 → 小練習」回答。
   - **題目**（作業、考題、有數字或條件的計算題）先拆解題目結構：題目在問什麼、已知條件、要求的未知量、會用到的觀念、容易誤解的地方；再講解題計畫、逐步解與驗算。不會直接跳答案，也不會只寫「依題意」。
3. 講完後會用按鈕問「你懂了嗎？」：
   - **懂了，幫我整理成筆記** → 先取得目前時間、整理草稿，再用 `subagent` 跑一次「筆記審查員」；通過才存檔。格式問題會自動修正、不打擾你；事實或說明不清楚時才會請你補充。
   - **還不是很懂** → 換比喻或拆步驟重講；連續三次改成一問一答。
   - **其他** → 依輸入內容回應；若是新問題就重新開始一輪。
4. 想找舊筆記：直接問「我之前的分數除法筆記」，它會用 `find_note` 找出來，必要時合併更新。

## 工具

| 工具 | 說明 |
|---|---|
| `get_current_time` | 取得本機時間，回傳 `YYYY/MM/DD HH:mm`、ISO 時間與 IANA 時區。日期不讓模型自己猜。 |
| `find_note` | 在指定資料夾找同名筆記；找到回傳 `found=true`、路徑、Markdown 全文、版本與下一個版本，找不到回傳 `found=false`。每次執行時才解析根目錄。 |
| `save_note` | 把 Markdown 全文寫入 `<根目錄>/<資料夾>/<標題>.md`；做格式自檢／輕度修正，同名筆記自動版本 +0.1 並在修訂紀錄最上面新增一行。回傳 `source` 說明是 Notebook、`notesDir` 或工作區。 |

### 筆記格式與版本

筆記依下列章節排列：原本的問題、題目拆解（解題型才有）、一句話重點、白話理解、為什麼要這樣做、常見錯誤、練習題與答案、參考來源、修訂紀錄。日期一律 `YYYY/MM/DD HH:mm`（24 小時制）。檔名經 sanitize（`/ \ : * ? " < > |` 與控制字元→`-`、≤120 字元），重名加 ` (2)`；內容無 BOM、檔尾單一換行。

版本與修訂紀錄由 `save_note` 工具自動處理，模型不用自己算：

- 新筆記：`v1.0`。
- 同名筆記（預設 overwrite=true）：讀舊版本後 +0.1（`v1.0` → `v1.1`），並在「修訂紀錄」最上面新增一行。合併時保留舊重點的責任在模型：先 `find_note` 讀舊內容、合併後再存。

## 設定

在 `cordis.patch.yml` 的 `learning-tutor-tools` 那一列可設定：

```yaml
notesDir: ''            # 空 = 跟 Notebook／工作區；給了就當作退路的絕對路徑
review:
  mode: always          # always | off（off 只做格式自檢，跳過子代理審查）
  maxRounds: 3          # 一輪審查上限（初審＋2 次修正）
  timeoutMs: 120000     # 子代理審查逾時（毫秒）
```

- `notesDir` 只作 fallback／覆寫：根目錄優先序是 **Notebook 服務 > `notesDir` > 工作區**。
- `find_note` 會把 `review` 設定（`mode`／`maxRounds`／`timeoutMs`）回傳給模型，小老師依 `review.mode` 決定是否跑子代理審查。
- `review.mode: off` 只給除錯用：跳過子代理審查，只靠 `save_note` 的格式自檢，因此可能存到未查證的事實，請謹慎使用。

## 與 Notebook 的關係

- 小老師**不硬依賴** Notebook：它自己就能寫 Markdown 檔。
- Notebook 的 Host 半註冊 `notebook` 服務並提供 `rootDir()`；小老師每次執行 `find_note`／`save_note` 時才解析根目錄，**不在啟動時快取**：
  1. `ctx.get('notebook')?.rootDir()` → 有就用。
  2. 否則 `notesDir` → 有就用。
  3. 否則目前工作區。
- 回覆會說明實際位置：走 Notebook 時「已存到 學習問答／〈標題〉（版本 vX.X）」；退回工作區時「未偵測到 Notebook 外掛，已存到工作區 學習問答／…」。
- 不讀 Notebook 的設定檔、不走 browser RPC／HTTP 取根目錄；根目錄的 UI 只在 Notebook 的「儲存設定」裡改。

## 限制

- 筆記是純 Markdown，沒有資料庫。安裝 Notebook 時寫進它的根目錄；未安裝時寫到 `notesDir` 或目前工作區的 `學習問答/`，換工作區就看不到。
- 每次存筆記會多一次子代理審查（延遲與 token 成本）。
- 時間取自執行 DSH 這台電腦的時鐘與時區，不是學生裝置的時區。
- `web_search` 需要 DSH 已設定可用的搜尋提供者；沒有提供者時工具回報錯誤，不會捏造資料。
- `ask_user_question` 需要對話介面支援提問卡；不支援時提示詞會退回編號選項。
- `review_note` 是 Host 工具，會用子代理審查草稿；若審查服務不可用，小老師會照「審查不可用」的規則告知學生並附草稿。
- 四個自訂工具只在選用本預設的會話中可見，其他智能體看不到。
- 安裝或更新後，既有會話保留原本的 preset；請開新會話選用。

## 目錄結構

| 路徑 | 說明 |
|---|---|
| `index.js` | Host 半：`get_current_time`、`find_note`、`save_note`、`review_note`；根目錄解析（Notebook 服務 → `notesDir` → 工作區）、檔名 sanitize、版本／修訂紀錄、原子寫入與審查整合 |
| `cordis.patch.yml` | bundle 層：插入 `learning-tutor` 智能體預設（persona＋工具）與 `learning-tutor-reviewer` 內部審查預設 |
| `locale/*.json` | 外掛管理頁的顯示文字（`en`、`zh`、`zh-TW`） |
| `icon.svg` | 外掛清單圖示 |
| `BRANCHING.md` | 分支規範（第 3 種：自有專案） |
| `tools/verify-bundle.mjs` | manifest、bundle、locale、icon 的靜態檢查 |
| `tools/check-tools.mjs` | Host 工具行為檢查：存檔正規化、版本、根目錄 fallback、四種 verdict、reviewer 工具隔離 |
| `tools/release.mjs` | 版本／tag 檢查與建立 |
| `.github/workflows/check.yml` | CI：語法、bundle、工具行為、icon、tag 對應 |

## 開發與驗證

```sh
node --check index.js
node tools/verify-bundle.mjs
node tools/check-tools.mjs
```

`tools/check-tools.mjs` 是純 Node、無網路的檢查，會用暫存目錄與假 ctx 驗證：存檔的 H1／版本／修訂紀錄／單一換行、`find_note` 版本與工作區 fallback、`review_note` 的 pass／fix-format／needs-user／unavailable、reviewer preset 的 `allow: []` 隔離。

修改後若是 link 安裝，改檔即生效；但工具程式碼在 Host 端，請開新會話或重啟 DSH 讓新的模組世代生效。

### 重啟 DSH 後的人工驗證清單

完整步驟與排查見 [docs/E2E.md](docs/E2E.md)。

`tools/check-tools.mjs` 只能驗證 Host 工具層（純 Node）；以下項目需要**重啟 DSH、開新會話選「學習問答小老師」**後實際跑一次：

1. **`review_note` 能 spawn 審查員並回傳 verdict**：問一題（例如「分數除法為什麼要乘以倒數」），講完選「懂了，幫我整理成筆記」。觀察是否出現一次 `review_note` 呼叫、審查員 preset 是 `learning-tutor-reviewer`，並依 `pass`／`fix-format`／`needs-user` 分流：格式錯 → 靜默修正後存檔；事實/不清楚 → 白話提問、不存檔；超過 3 輪 → 停止並附草稿。
2. **`rootDir` 偵測（Notebook 服務）**：安裝並啟用 dsh-notebook，在「儲存設定 → 本地」把根目錄設為自訂資料夾；存一筆後確認 `save_note` 回傳 `source=notebook`、檔案落在該資料夾的 `學習問答/`，且 Notebook 頁約 2 秒內出現。再停用 dsh-notebook → 存一筆應回傳 `source=notesDir`（若設了）或 `source=workspace`，且回覆說明「未偵測到 Notebook 外掛…」。
3. **`review.mode: off` 的實際行為**：在 profile patch 把 `learning-tutor-tools` 的 `review.mode` 改成 `off` 並重啟；存筆記時 `find_note` 應回傳 `review.mode=off`，小老師跳過子代理審查、直接 `save_note`（仍做格式自檢）。
4. **同名筆記版本＋修訂紀錄（真實目錄）**：對同一標題存兩次，第二次應為 `v1.1`、修訂紀錄最上面新增一行、舊重點保留、檔尾單一換行。

## 分支與發佈

本 repo 依 elf-team-rule **第 3 種（自有專案）** 運作，詳見 [BRANCHING.md](BRANCHING.md)：

- `main`：主庫，只從 `release` 快轉，不在上面提交。
- `dev`：整合分支，只接受開發分支的 PR 合併。
- `release`：唯一的穩定版，只從測過的 `dev` 快轉。
- 開發分支：`feat/*`、`fix/*`、`docs/*`、`chore/*`、`test/*`，從 `dev` 開出。
- 開發分支推上去後對 `dev` 開 PR；**PR 由維護者合併**，AI 助手只開 PR，不自行合併。

發佈：

```sh
node tools/release.mjs --dry-run   # 確認會打哪個 tag
node tools/release.mjs             # 驗證 bundle 與工具測試，建立 v<package.json version>
git push origin release            # 先 release
git push origin main               # 再 main（快轉）
git push origin v<版本>            # 最後 tag
gh release create v<版本> --title v<版本> --generate-notes
```

## 授權

本套件以 MIT 授權釋出，詳見 [LICENSE](LICENSE)。

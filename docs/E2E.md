# Live E2E（重啟後）

> 驗證 `review_note` 真的 spawn 審查員，且 `find_note`／`save_note` 的 `source=notebook`。
> Notebook 根目錄由它的「儲存設定 → 本地」決定，預設 `~/.dsh/notebook/notes`。

## 前置

- [ ] 完全關閉 DSH（不是重新整理），再重新開啟。
- [ ] 新對話，智能體選 **學習問答小老師**。

## 步驟 1：第一次存筆記

1. 問：「分數除法為什麼要乘以倒數？」
2. 等它講完，按「懂了，幫我整理成筆記」。
3. 預期：
   - 一次 `review_note` 工具呼叫（不是 `subagent`）。
   - 存檔訊息：「已存到 學習問答／分數除法為什麼要乘以倒數（版本 v1.0）」。
4. 預期檔案：`<root>/學習問答/分數除法為什麼要乘以倒數.md`
   - 第一行 `# 分數除法為什麼要乘以倒數`
   - 含 `版本：v1.0`、`## 修訂紀錄`、檔尾單一換行。

## 步驟 2：第二次存同標題

1. 再問同一題（或換句話問），再選「懂了」。
2. 預期：版本 `v1.1`，`## 修訂紀錄` 最上面多一行，舊重點保留。

## 步驟 3：Notebook 端

1. 開 Notebook 頁（左側「筆記本」）。
2. 預期：`學習問答` 資料夾出現，內含更新後的筆記；約 2 秒內同步，不用重載。

## 失敗排查

| 現象 | 可能原因 | 檢查 |
|---|---|---|
| 存檔訊息說「工作區」 | `notebook` 服務沒載入 | 確認 `include:notebook` 是 active；必要時再重啟 |
| `review_note` 回 `unavailable` | 審查員 spawn 失敗 | 檢查 `subagents` 服務、`learning-tutor-reviewer` preset |
| 版本沒 +0.1 | `find_note` 沒找到舊檔 | 確認標題／資料夾一致、root 正確 |
| Notebook 看不到 | 根目錄不同 | 設定 → 儲存設定 → 本地，確認目錄 |

## 跑完後

把結果貼回來，或直接說「跑完了」，維護者會驗證：

```sh
ls -la "$HOME/.dsh/notebook/notes/學習問答"
grep -n '版本：' "$HOME/.dsh/notebook/notes/學習問答/分數除法為什麼要乘以倒數.md"
```

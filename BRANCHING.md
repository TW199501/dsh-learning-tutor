# 分支規範：本 repo 為【第 3 種：自有專案】

> 依 elf-team-rule 的「三種 repo 類型（貢獻型 fork／私有 fork／自有專案）」；本檔只記錄這個 repo 的設定。人與 AI 動手前請先讀完本檔。

## 本 repo 資訊

| 項目 | 值 |
| --- | --- |
| 類型 | 第 3 種：自有專案（沒有上游） |
| 本 repo（`origin`） | `TW199501/dsh-learning-tutor` |
| 部署位置 | 無部署環境；使用者以 `dsh plugin add` 直接安裝（開發機以本機目錄 link 安裝，改檔即生效） |
| 版本與 tag | 版本號是外掛自身的語意化版本（目前 `1.1.0`）；tag 為 `v<版本>`，由 `tools/release.mjs` 建立 |

行尾：LF，由 `.gitattributes` 規定。

## 分支用途

| 分支 | 用途 | 可否提交 | 從哪裡更新 |
| --- | --- | --- | --- |
| `main` | 主庫，只用來同步 | **不提交，只快轉** | `release` |
| `dev` | 整合測試 | 只能經由開發分支合併 | — |
| `feat/`、`fix/`、`docs/`、`chore/`、`test/` | 開發 | 可以 | 從 `dev` 開出 |
| `release` | 唯一的穩定版，發佈用 | **不提交，只快轉** | 測過的 `dev`（緊急修正時 `hotfix/`） |
| `hotfix/` | 緊急修正正式版 | 可以 | 從 `origin/release` 開出 |

開發分支命名 `<類型>/<英文短名>`（類型：`feat`、`fix`、`docs`、`chore`、`test`、`hotfix`）；有工作單時在短名前加編號，例如 `feat/e-123-review-note`。

## 常用指令

開發：

```
git fetch origin
git switch -c feat/<短名> origin/dev
```

推分支後對 `dev` 開 PR；**PR 由維護者合併**，AI 助手只開 PR，不自行合併（使用者明示例外時除外）。

發佈（`dev` 測試通過後）：

```
git fetch origin
git log --oneline origin/release..origin/dev   # 先列出會帶進去的提交，給使用者確認
git switch release
git merge --ff-only origin/release   # 先把本機 release 更新到最新
git merge --ff-only origin/dev
git push origin release
```

更新主庫：

```
git fetch origin
git log --oneline origin/main..origin/release   # 先列出會帶進去的提交
git switch main
git merge --ff-only origin/release
git push origin main
```

打版本 tag（版本號是外掛自己的語意化版本，見 `tools/release.mjs`）：

```
node tools/release.mjs --dry-run   # 確認會打哪個 tag
node tools/release.mjs             # 驗證 bundle 與工具測試，建立 v<package.json version>
git push origin v<版本>
gh release create v<版本> --title v<版本> --generate-notes   # 建立 GitHub Release
```

推送 tag 只會建立 tag，不會自動產生 GitHub Release；最後一步要明確建立。

緊急修正（hotfix，`dev` 有未測完的內容時）：

```
git fetch origin
git switch -c hotfix/<短名> origin/release
# 修改、測試、提交後
git push -u origin hotfix/<短名>
gh pr create --repo TW199501/dsh-learning-tutor --draft --base release --head hotfix/<短名> --title "hotfix: <說明>（僅觸發 CI，不要合併）" --body "<說明>"
git log --oneline origin/release..origin/hotfix/<短名>   # 先列出會帶進去的提交，給使用者確認
git fetch origin && git switch release && git merge --ff-only origin/release && git merge --ff-only origin/hotfix/<短名> && git push origin release
git fetch origin && git switch dev && git merge --ff-only origin/dev
git log --oneline origin/dev..dev   # 必須是空的；有輸出 → 本機 dev 有沒推的提交，停下來回報
git merge --no-edit origin/release   # 有衝突 → git merge --abort，停下來回報
git push origin dev
git switch main && git merge --ff-only origin/main && git merge --ff-only origin/release && git push origin main
```

## 分支保護設定建議

建議在 GitHub 設定分支保護規則（Branch Protection Rules 或 Ruleset）：

* **`main` 與 `release`**：禁止 force push、禁止刪除、admin 也套用。**不要**設「必須經過 Pull Request」：這兩條分支是在本機 `merge --ff-only` 後直接 push 的，GitHub 的 PR 合併會產生新提交或新 SHA，無法快轉。
  * 本 repo 是 user-owned，GitHub **不支援**「只允許維護者 push」的使用者／團隊限制（API 會回 `422 Only organization repositories can have users and team restrictions`）；push 權限靠 repo 權限管理（只有維護者有 write），不要依賴 branch protection 的 restrictions。
* **`dev`**：禁止 force push、禁止刪除；開發分支一律經 PR 合併，用 merge commit，維護者保留直接 push 權限，給 hotfix 發佈後的 `release` → `dev` 合回使用。

## 禁止事項

* 不在 `main`、`release` 上提交，也不 force push。緊急修正一律走 hotfix。
* 不在 check runs 未全部通過、或沒有 CI 且使用者未明確同意例外時快轉 `release`。
* 不把 `main` 當穩定版或發佈來源；發佈一律用 `release`（外掛使用者可安裝 `main` 或 `v<版本>` tag，但正式對外版本以 tag 為準）。
* 不直接在 `dev` 上開發。
* AI 助手只建立 PR 讓維護者合併，不自行合併 PR、不快轉 `main`／`release`；使用者明示例外時才照其指示。
* `--ff-only` 失敗或合併有衝突時，停下來回報，不要自行處理。
* 本 repo 的目錄可能同時以 link 方式安裝在開發機的 profile；切換分支會改到使用中的外掛，測試完再合併，必要時重新載入頁面。

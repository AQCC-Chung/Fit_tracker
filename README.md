# FitTracker

引導式重量訓練紀錄：課表模板、排程、逐組引導、組間計時、動作庫分類換動作、
歷史與 PR、Supabase 同步（本機優先）。

## 開發

```bash
npm install
npm run dev
npm test
npm run build
```

## 後端（Supabase）

- 預設連到作者的 Supabase 專案（anon key 為公開金鑰，資料由 RLS 保護，
  公開註冊關閉，僅作者與受邀帳號可登入；資料以 user_id＋RLS 隔離）。
- 使用自己的後端：設定頁「後端連線」填自己的 Project URL 與 anon key，
  或用設定連結（`#sb_url=...&sb_key=...`）自動填入。
- 自建後端步驟：在自己的 Supabase 專案依序執行 `supabase/migrations/` 的 SQL，
  Auth 設定 Site URL／Redirect URLs 為本網站網址，開啟 Email 註冊。

## 邀請制多用戶（作者專案）

作者專案維持關閉公開註冊，由作者在 Supabase Dashboard >
Authentication > Users 以 Invite user 逐一邀請熟人；受邀者用預設後端
登入即可，課表用設定頁「問卷產生課表」產生自己的，資料以 RLS 隔離、
互不可見。既有專案開放邀請前先在 SQL Editor 執行
`supabase/migrations/20261226_multi_user_invite.sql`
（排程主鍵改複合鍵＋新使用者自動 seed 動作庫），再部署含
`onConflict: 'user_id,id'` 的前端，順序不可顛倒。

## 分享版建置（用本前端＋自己的 Supabase）

資料與帳號完全在使用者自己手上，作者不保管。摘要：

1. 註冊 Supabase 免費專案（Region 選近的，資料庫密碼自設自保管）。
2. Authentication > Users 先建立自己的登入帳號（動作 seed 寫入已存在使用者）。
3. SQL Editor 貼上執行一鍵 SQL [`supabase/setup.sql`](supabase/setup.sql)：
   7 張表＋RLS（user_id 隔離）＋154 個動作 seed，不含個人課表；可重複執行。
4. Authentication > URL Configuration：Site URL 填
   `https://aqcc-chung.github.io/Fit_tracker/`，Redirect URLs 加
   `https://aqcc-chung.github.io/Fit_tracker/**`。建好帳號後建議關閉公開註冊。
5. app 設定頁「後端連線」填自己的 Project URL 與 anon key
   （或用設定連結 `#sb_url=...&sb_key=...`），重新整理後登入。
6. 設定頁「問卷產生課表」產生自己的課表；完成一組訓練驗證同步
   （sessions／set_records 出現紀錄、待同步歸零）。
7. 建立每日保活排程（見下節），避免免費專案 7 天無活動被暫停。

service_role key 永不進前端或聊天，本系統不需要它；
anon key 為公開金鑰，保護靠 RLS。逐步版建置信（含檢查點）由作者另行提供。

## 部署

push main → GitHub Actions → GitHub Pages（`/Fit_tracker/`）。

## Supabase 保活（自建後端必做）

免費專案 7 天無活動會被暫停。請你的 Muse 建立每日排程，
對自己專案發一次查詢保活（HTTP 200 靜默、非 200 才回報）：

```bash
curl -s -o /dev/null -w '%{http_code}' \
  'https://<你的專案>.supabase.co/rest/v1/templates?select=slug&limit=1' \
  -H 'apikey: <你的 anon key>'
```

## 新增／自建動作補齊流程

新增動作必須欄位完整才進動作庫，流程固化於 `src/fittracker/library.ts`：

1. 先查別名與既有動作（如「腿部伸展機」＝坐姿腿屈伸
   `seated-leg-extension`、「腿部彎舉機」＝坐姿腿彎舉
   `seated-leg-curl`），命中直接用既有完整條目，不建重複 custom。
2. 真正的新動作由 `completeCustomExercise` 補齊中英文名、肌群、模式、
   器材、休息秒數、預設次數與重量語意；`validateExerciseEntry`
   檢查缺欄位，半成品不允許寫入。
3. 本機舊 custom 條目讀取時自動修復缺欄位。
4. 登入時同步雲端 `exercises`（欄位以 `supabase/setup.sql` 為準：
   slug、name_en、name_zh、category、equipment、
   default_rest_seconds、notes_zh）。

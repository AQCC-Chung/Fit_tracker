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
  公開註冊關閉，僅作者帳號可登入）。
- 使用自己的後端：設定頁「後端連線」填自己的 Project URL 與 anon key，
  或用設定連結（`#sb_url=...&sb_key=...`）自動填入。
- 自建後端步驟：在自己的 Supabase 專案依序執行 `supabase/migrations/` 的 SQL，
  Auth 設定 Site URL／Redirect URLs 為本網站網址，開啟 Email 註冊。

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

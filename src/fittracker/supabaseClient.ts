import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase client：預設用 Vite 環境變數（Frank 的專案），
 * 使用者可在設定頁填自己的 Project URL＋anon key（存 localStorage），
 * 或點設定連結（#sb_url=...&sb_key=...）自動填入。
 * anon key 可放前端，資料保護靠 RLS；service_role key 永不進前端。
 */
const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const envAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const URL_KEY = 'ft2_supabase_url';
const ANON_KEY = 'ft2_supabase_anon_key';

export interface BackendConfig {
  url: string;
  anonKey: string;
  /** true=使用者自訂後端，false=預設後端 */
  custom: boolean;
}

// 設定連結：#sb_url=<url>&sb_key=<anon key>，讀入後清除 hash 避免留在網址列
function consumeSetupLink(): void {
  try {
    if (!window.location.hash.includes('sb_url=')) return;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const url = params.get('sb_url');
    const key = params.get('sb_key');
    if (url && key) {
      // 安全：設定連結只接受官方 Supabase 網域且須使用者確認，
      // 避免第三方連結無聲把後端換成攻擊者專案竊取登入密碼
      const host = new URL(url).hostname;
      const isSupabase = host.endsWith('.supabase.co');
      if (isSupabase && window.confirm(
        `要把 FitTracker 後端切換為 ${host} 嗎？\n切換後登入與訓練資料將送往該專案。`)) {
        localStorage.setItem(URL_KEY, url);
        localStorage.setItem(ANON_KEY, key);
      }
    }
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch {
    // 解析失敗維持原設定
  }
}
consumeSetupLink();

// 邀請／重設密碼連結：hash 帶 type=invite|recovery 與一次性 token，
// supabase-js 會自動建立 session 並清掉 hash；先記下類型，
// 前端據此顯示「設定密碼」，否則受邀者登入一次後沒有密碼可用。
export const pendingPasswordSetup: boolean = (() => {
  try {
    const type = new URLSearchParams(window.location.hash.slice(1)).get('type');
    return type === 'invite' || type === 'recovery';
  } catch {
    return false;
  }
})();

export function getBackendConfig(): BackendConfig | null {
  try {
    const url = localStorage.getItem(URL_KEY);
    const anonKey = localStorage.getItem(ANON_KEY);
    if (url && anonKey) return { url, anonKey, custom: true };
  } catch {
    // 落到預設
  }
  if (envUrl && envAnonKey) return { url: envUrl, anonKey: envAnonKey, custom: false };
  return null;
}

export function saveBackendConfig(url: string, anonKey: string): void {
  localStorage.setItem(URL_KEY, url.trim());
  localStorage.setItem(ANON_KEY, anonKey.trim());
  client = null;
}

export function clearBackendConfig(): void {
  localStorage.removeItem(URL_KEY);
  localStorage.removeItem(ANON_KEY);
  client = null;
}

/** 產生設定連結：對方點開即自動填入後端設定（anon key 為公開金鑰）。 */
export function backendSetupLink(url: string, anonKey: string): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#sb_url=${encodeURIComponent(url)}&sb_key=${encodeURIComponent(anonKey)}`;
}

let client: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return getBackendConfig() !== null;
}

export function getSupabase(): SupabaseClient | null {
  const config = getBackendConfig();
  if (!config) return null;
  try {
    if (!client) client = createClient(config.url, config.anonKey);
  } catch (e) {
    console.error('Supabase 設定無效，視為未設定', e);
    return null;
  }
  return client;
}

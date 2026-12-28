// FitTracker 邀請熟人：僅專案擁有者可邀請，受邀者不能再邀請別人。
// service_role key 由 Supabase 自動注入函式環境，永不進前端。
// 部署：Supabase Dashboard > Edge Functions > invite-user 貼上本檔。
// 環境變數 OWNER_EMAIL 設為擁有者 email（未設時用預設值）。
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: '方法不支援' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const ownerEmail = (Deno.env.get('OWNER_EMAIL') ?? 'aqwezc12@gmail.com').toLowerCase();

  // 驗證呼叫者身分
  const authHeader = req.headers.get('Authorization') ?? '';
  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error: authError } = await caller.auth.getUser();
  if (authError || !user) return json({ error: '請先登入' }, 401);
  if ((user.email ?? '').toLowerCase() !== ownerEmail) {
    return json({ error: '此功能不開放受邀者再邀請別人，僅專案擁有者可邀請。' }, 403);
  }

  let email = '';
  try {
    email = String((await req.json())?.email ?? '').trim().toLowerCase();
  } catch {
    return json({ error: '請求格式錯誤' }, 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: 'email 格式不正確' }, 400);
  }
  if (email === ownerEmail) return json({ error: '這是你自己的 email，不需邀請' }, 400);

  const admin = createClient(url, serviceKey);
  const { error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: 'https://aqcc-chung.github.io/Fit_tracker/',
  });
  if (error) {
    const msg = error.message ?? '';
    if (/already.*registered|already.*exists/i.test(msg)) {
      return json({ error: '此 email 已註冊或已受邀，請對方直接登入或查收先前邀請信' }, 409);
    }
    if (/rate limit|too many/i.test(msg)) {
      return json({ error: '寄信額度暫時用完（免費版每小時約 2–4 封），請稍後再邀請' }, 429);
    }
    return json({ error: `邀請失敗：${msg}` }, 500);
  }
  return json({ ok: true, email }, 200);
});

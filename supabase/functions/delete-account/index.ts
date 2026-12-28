// 刪除自己的帳號與全部資料：驗證 JWT 後以 service_role 刪 auth 使用者，
// public 各表 user_id 外鍵 cascade 一併刪除。擁有者帳號禁止自刪（防誤刪專案主帳號）。
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status, headers: { ...cors, 'Content-Type': 'application/json' },
    });
  const authHeader = req.headers.get('Authorization') ?? '';
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const { data: { user }, error } = await supabase.auth.getUser(
    authHeader.replace('Bearer ', ''),
  );
  if (error || !user) return json({ error: '未登入或登入已過期' }, 401);
  const ownerEmail = Deno.env.get('OWNER_EMAIL') ?? 'aqwezc12@gmail.com';
  if (user.email === ownerEmail) {
    return json({ error: '專案擁有者帳號不能在此刪除' }, 403);
  }
  const { error: delError } = await supabase.auth.admin.deleteUser(user.id);
  if (delError) return json({ error: `刪除失敗：${delError.message}` }, 500);
  return json({ ok: true });
});

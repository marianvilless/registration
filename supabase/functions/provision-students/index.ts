// Secure bulk provisioning for student IDs MSS-2026-0001 through MSS-2026-0970.
// Deploy with: supabase functions deploy provision-students
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

const passwordAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%_-';
function makeTemporaryPassword(length = 24): string {
  const limit = Math.floor(256 / passwordAlphabet.length) * passwordAlphabet.length;
  let password = '';
  while (password.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length * 2));
    for (const byte of bytes) {
      if (byte >= limit) continue;
      password += passwordAlphabet[byte % passwordAlphabet.length];
      if (password.length === length) break;
    }
  }
  return password;
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'POST required.' }, 405);

  const authorization = request.headers.get('Authorization');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!authorization || !supabaseUrl || !serviceRoleKey) return json({ error: 'Function configuration or authorization is missing.' }, 401);

  // Verify caller identity and role using their access token; never trust a client-supplied role.
  const callerClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await callerClient.auth.getUser();
  if (callerError || callerData.user?.app_metadata?.role !== 'admin') {
    return json({ error: 'Only an authenticated school administrator can provision accounts.' }, 403);
  }

  let body: { studentIds?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Request must contain JSON.' }, 400);
  }

  if (!Array.isArray(body.studentIds) || body.studentIds.length < 1 || body.studentIds.length > 25) {
    return json({ error: 'Provide between 1 and 25 student IDs per request.' }, 400);
  }

  const ids = body.studentIds.map(id => typeof id === 'string' ? id.toLowerCase().trim() : '');
  if (ids.some(id => !/^mss-2026-(?:00(?:0[1-9]|[1-9]\d)|0[1-9]\d{2})$/.test(id)) || new Set(ids).size !== ids.length) {
    return json({ error: 'IDs must be unique and in the range mss-2026-0001 through mss-2026-0970.' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const results = [];
  for (const studentId of ids) {
    const email = `${studentId}@students.marianville.edu.pg`;
    const password = makeTemporaryPassword();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { student_id: studentId, must_change_password: true },
      app_metadata: { role: 'student' },
    });

    if (error) {
      results.push({ studentId, email, status: 'failed', error: error.message });
      continue;
    }
    results.push({ studentId, email, userId: data.user.id, temporaryPassword: password, status: 'created' });
  }

  // Secrets are returned only to the authenticated admin caller; do not log this payload.
  return json({ results });
});

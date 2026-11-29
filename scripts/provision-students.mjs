// Run locally with Node.js 20+ after installing @supabase/supabase-js.
// Required environment variables:
// SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_ADMIN_EMAIL, SUPABASE_ADMIN_PASSWORD
// Optional: OUTPUT_FILE (defaults to ./student-credentials.csv)
// The output file is created with owner-only permissions and is never committed.
import { createClient } from '@supabase/supabase-js';
import { appendFile, chmod, writeFile } from 'node:fs/promises';

const required = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_ADMIN_EMAIL', 'SUPABASE_ADMIN_PASSWORD'];
for (const name of required) {
  if (!process.env[name]) throw new Error(`Missing environment variable ${name}`);
}

const supabaseUrl = process.env.SUPABASE_URL.replace(/\/$/, '');
const outputFile = process.env.OUTPUT_FILE || './student-credentials.csv';
const studentIds = Array.from({ length: 970 }, (_, index) => `mss-2026-${String(index + 1).padStart(4, '0')}`);
const csvCell = value => `"${String(value ?? '').replaceAll('"', '""')}"`;

// Create a new file only. This avoids overwriting an earlier credentials file.
await writeFile(outputFile, 'student_id,email,user_id,temporary_password,status,error\n', { flag: 'wx', mode: 0o600 });
await chmod(outputFile, 0o600);

const client = createClient(supabaseUrl, process.env.SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data: authData, error: authError } = await client.auth.signInWithPassword({
  email: process.env.SUPABASE_ADMIN_EMAIL,
  password: process.env.SUPABASE_ADMIN_PASSWORD,
});
if (authError || !authData.session) throw new Error(`Admin sign-in failed: ${authError?.message || 'No session returned.'}`);
if (authData.user?.app_metadata?.role !== 'admin') throw new Error('The signed-in account does not have app_metadata.role = admin.');

const functionUrl = `${supabaseUrl}/functions/v1/provision-students`;
let created = 0;
let failed = 0;
for (let offset = 0; offset < studentIds.length; offset += 25) {
  const batch = studentIds.slice(offset, offset + 25);
  const response = await fetch(functionUrl, {
    method: 'POST',
    headers: {
      apikey: process.env.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${authData.session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ studentIds: batch }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(payload.results)) {
    throw new Error(`Provisioning batch ${offset + 1}-${offset + batch.length} failed (HTTP ${response.status}). Check the function logs, then inspect Supabase Auth before retrying; accounts may already have been created.`);
  }

  const lines = payload.results.map(result => {
    if (result.status === 'created') created += 1;
    else failed += 1;
    return [result.studentId, result.email, result.userId || '', result.temporaryPassword || '', result.status, result.error || '']
      .map(csvCell).join(',');
  }).join('\n') + '\n';
  await appendFile(outputFile, lines, { mode: 0o600 });
  await chmod(outputFile, 0o600);
  console.log(`Processed ${Math.min(offset + batch.length, studentIds.length)} / ${studentIds.length}; created ${created}, failed ${failed}.`);
}

await client.auth.signOut();
console.log(`Finished. Private credentials file: ${outputFile}`);
console.log('Deliver the temporary credentials securely and ask students to change their password after signing in. Do not upload or commit this CSV.');

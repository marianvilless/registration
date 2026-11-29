# Provisioning student accounts safely

This creates 970 Supabase Auth accounts for IDs `mss-2026-0001` through `mss-2026-0970`, with emails such as `mss-2026-0001@students.marianville.edu.pg`. Supabase Auth generates the user UUIDs. Each account gets a unique random temporary password. Credentials are written to a new local CSV file with owner-only permissions; the file is not tracked by Git.

## 1. Deploy the Edge Function

Install and sign in to the [Supabase CLI](https://supabase.com/docs/guides/cli), link the correct Supabase project, then from the repository root run:

```sh
supabase link --project-ref nebnlgyqcbdrqfmliudz
supabase functions deploy provision-students
```

The function uses Supabase's server-side `SUPABASE_SERVICE_ROLE_KEY` environment variable. Never put that key in the browser, repository, SQL, or a command-line argument.

## 2. Install the local runner

From the `scripts` directory:

```sh
npm install
```

Set these environment variables in your local terminal (use the project's publishable/anon key, not its service-role key):

- `SUPABASE_URL` — project URL
- `SUPABASE_ANON_KEY` — project publishable/anon key
- `SUPABASE_ADMIN_EMAIL` — an existing administrator's email
- `SUPABASE_ADMIN_PASSWORD` — that administrator's password

The administrator must have `app_metadata.role` set to `admin`. The runner signs in as that administrator and the Edge Function independently verifies the admin role before creating accounts.

Then run:

```sh
npm run provision:students
```

The runner writes `student-credentials.csv` to the current directory. It will refuse to overwrite an existing file. Store it securely, distribute each temporary password privately, and delete the file after distribution. Never commit or email the CSV in plain text.

The runner processes 25 students per request and reports failures. If a batch request fails or times out, check Supabase Authentication before retrying: accounts may have been created even if the response was lost. Existing accounts are not given a new password by this script; reset those through the trusted Supabase admin workflow.

## Password changes

After signing in, students can use the **Change password** section in their student account. They should choose a new password immediately and keep it private.

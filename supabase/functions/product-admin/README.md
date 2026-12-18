# product-admin

ESMNT OS's bridge into each product's own back end. The browser never holds a product's keys:
it calls this function with the staff member's ESMNT OS session, the function checks their access
with ESMNT OS's own database rules, then acts on the product and writes the call to the audit log.

| Action | Who | What it does in Mokhtar |
|---|---|---|
| `health` | can see the product | Times a call to Mokhtar's Supabase Auth and counts companies |
| `usage` | can see the product | Users, companies, memberships, events in the last 30 days, tickets |
| `sync_users` | Run products | Copies Mokhtar users into Product users with their role and company; companies become customers (matched by name) |
| `suspend_user` / `restore_user` | Run products | Bans or un-bans the user in Mokhtar's Supabase Auth |
| `reset_password` | Run products | Has Mokhtar send its own password-reset email |
| `pause_org` / `resume_org` | Run products | Sets `organizations.disabled`, like Mokhtar's staff portal |

## Connecting Mokhtar

Set these as secrets on the ESMNT OS Supabase project (Dashboard › Edge Functions › Secrets, or
`supabase secrets set`). Never commit them or paste them in chat.

- `MOKHTAR_SUPABASE_URL`: `https://<mokhtar project ref>.supabase.co`
- `MOKHTAR_SERVICE_ROLE_KEY`: from the Mokhtar project's API keys
- `MOKHTAR_RESET_REDIRECT` (optional): where the reset email returns people, for example `https://app.mokhtar.io/reset`

Then deploy: `supabase functions deploy product-admin`.

Try **Check connection** on Mokhtar's product page first. It only reads. Sync users writes to ESMNT OS
only. Suspend, restore, reset and pause change Mokhtar itself.

## Tests

`deno test --allow-env supabase/functions/product-admin/` runs the Mokhtar adapter against a
stand-in for both projects. No network or keys are needed.

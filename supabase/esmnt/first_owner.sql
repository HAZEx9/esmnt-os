-- ESMNT OS · built on Quasar by Haze
-- Run once on a fresh ESMNT OS database (SQL editor, or psql) to add the first owner.
-- Fill in the two values below first. Nothing here is real until you run it, and this file
-- holds no one's details: keep it that way when you commit.
--
-- Then create the login for the same email in Supabase (Authentication > Users > Add user,
-- with "Auto confirm"). The pending link joins the login to the person the moment it is made.
-- On first sign-in ESMNT OS asks them to set up two-step sign-in with an authenticator app.

\set owner_name  'Your Name'
\set owner_email 'you@esmnt.com'

begin;

insert into public.people (id, name, title, email, owner, start_date)
values ('owner-1', :'owner_name', 'Founder', lower(:'owner_email'), true, current_date)
on conflict (id) do nothing;

insert into public.pending_links (email, person_id, role_id)
values (lower(:'owner_email'), 'owner-1', 'owner')
on conflict (email) do update set person_id = excluded.person_id, role_id = excluded.role_id;

commit;

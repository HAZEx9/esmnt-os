-- Quasar · designed and built by Haze
-- The five "Sales agent n" placeholders from the starter directory were test data.
-- Applied by hand on 2026-10-06; kept here so a fresh project ends up the same.
update public.kv
set value = (select coalesce(jsonb_agg(p), '[]'::jsonb)::text
             from jsonb_array_elements(value::jsonb) p
             where p->>'id' not like 'sales-agent-%'),
    version = version + 1, updated_at = now()
where key = 'floorplan:people:v2';

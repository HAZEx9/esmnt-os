-- Quasar · designed and built by Haze
-- The floor plan: desks drawn to the real room, with each desk's equipment checklist.
insert into public.desks (id, name, x, y, profile) values
  ('desk-01', 'Desk 01', 49.8, 24.6, 'agent'),
  ('desk-02', 'Desk 02', 52.9, 24.6, 'agent'),
  ('desk-03', 'Desk 03', 56.0, 24.6, 'agent'),
  ('desk-04', 'Desk 04', 65.2, 24.6, 'agent'),
  ('desk-05', 'Desk 05', 68.4, 24.6, 'agent'),
  ('desk-06', 'Desk 06', 49.8, 33.1, 'agent'),
  ('desk-07', 'Desk 07', 52.9, 33.1, 'agent'),
  ('desk-08', 'Desk 08', 56.0, 33.1, 'agent'),
  ('desk-09', 'Desk 09', 65.2, 33.1, 'agent'),
  ('desk-10', 'Desk 10', 68.4, 33.1, 'agent'),
  ('desk-11', 'Desk 11', 49.8, 38.1, 'agent'),
  ('desk-12', 'Desk 12', 52.9, 38.1, 'agent'),
  ('desk-13', 'Desk 13', 56.0, 38.1, 'agent'),
  ('desk-14', 'Desk 14', 65.2, 38.1, 'agent'),
  ('desk-15', 'Desk 15', 68.4, 38.1, 'agent'),
  ('desk-16', 'Desk 16', 49.8, 46.6, 'agent'),
  ('desk-17', 'Desk 17', 52.9, 46.6, 'agent'),
  ('desk-18', 'Desk 18', 56.0, 46.6, 'agent'),
  ('desk-19', 'Desk 19', 65.2, 46.6, 'agent'),
  ('desk-20', 'Desk 20', 68.4, 46.6, 'agent'),
  ('desk-21', 'Desk 21', 49.8, 51.6, 'agent'),
  ('desk-22', 'Desk 22', 52.9, 51.6, 'agent'),
  ('desk-23', 'Desk 23', 56.0, 54.3, 'agent'),
  ('desk-24', 'Desk 24', 65.2, 51.6, 'agent'),
  ('desk-25', 'Desk 25', 68.4, 51.6, 'agent'),
  ('desk-26', 'Desk 26', 49.8, 60.1, 'agent'),
  ('desk-27', 'Desk 27', 52.9, 60.1, 'agent'),
  ('desk-29', 'Desk 29', 65.2, 60.1, 'agent'),
  ('desk-30', 'Desk 30', 68.4, 60.1, 'agent'),
  ('desk-31', 'Desk 31', 49.8, 65.1, 'agent'),
  ('desk-32', 'Desk 32', 52.9, 65.1, 'agent'),
  ('desk-33', 'Desk 33', 56.0, 65.1, 'agent'),
  ('desk-34', 'Desk 34', 65.2, 65.1, 'agent'),
  ('desk-35', 'Desk 35', 68.4, 65.1, 'agent'),
  ('desk-36', 'Desk 36', 49.8, 73.6, 'agent'),
  ('desk-37', 'Desk 37', 52.9, 73.6, 'agent'),
  ('desk-38', 'Desk 38', 56.0, 73.6, 'agent'),
  ('desk-39', 'Desk 39', 65.2, 73.6, 'agent'),
  ('desk-40', 'Desk 40', 68.4, 73.6, 'agent'),
  ('desk-41', 'Desk 41', 49.8, 78.6, 'agent'),
  ('desk-42', 'Desk 42', 52.9, 78.6, 'agent'),
  ('desk-43', 'Desk 43', 56.0, 78.6, 'agent'),
  ('desk-44', 'Desk 44', 65.2, 78.6, 'agent'),
  ('desk-45', 'Desk 45', 68.4, 78.6, 'agent'),
  ('desk-46', 'Desk 46', 49.8, 86.4, 'agent'),
  ('desk-47', 'Desk 47', 52.9, 86.4, 'agent'),
  ('desk-48', 'Desk 48', 56.0, 86.4, 'agent'),
  ('desk-49', 'Desk 49', 65.2, 86.4, 'agent'),
  ('desk-50', 'Desk 50', 68.4, 86.4, 'agent'),
  ('reception', 'Reception', 41.8, 63.0, 'reception'),
  ('hamzeh-s-office', 'Hamzeh''s office', 29.0, 36.5, 'office'),
  ('hasan-s-office', 'Hasan''s office', 81.0, 43.5, 'office')
on conflict (id) do nothing;

-- Each desk gets the checklist for its kind: agent desks have two screens, offices one,
-- reception the same without a headset.
insert into public.desk_items (desk_id, item)
select d.id, i.item
from public.desks d
cross join lateral unnest(case d.profile
  when 'agent' then array['PC','PC power','Monitor 1','Monitor 2','Screen 1 power','Screen 2 power','HDMI 1','HDMI 2','Keyboard','Mouse','Mouse pad','Headset','LAN cable','Chair']
  when 'office' then array['PC','PC power','Monitor 1','Screen 1 power','HDMI 1','Keyboard','Mouse','Mouse pad','Headset','LAN cable','Chair']
  else array['PC','PC power','Monitor 1','Screen 1 power','HDMI 1','Keyboard','Mouse','Mouse pad','LAN cable','Chair'] end) as i(item)
on conflict do nothing;

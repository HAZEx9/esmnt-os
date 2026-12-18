-- Quasar · designed and built by Haze
-- Mini-games: chess, snake and four of our own. Pages only - scores stay on each device -
-- so every role gets them.
update public.roles set pages = pages || array['/games/chess', '/games/snake', '/games/lantern-run', '/games/rock-drift', '/games/letterlock', '/games/hop-lane']
  where not pages @> array['/games/chess'];

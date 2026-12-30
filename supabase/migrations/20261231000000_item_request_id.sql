alter table public.items
  add column request_id uuid,
  add unique (user_id, request_id);

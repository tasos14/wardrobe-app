create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  location_mode text not null default 'none' check (location_mode in ('device', 'city', 'none')),
  city_name text,
  city_lat double precision check (city_lat between -90 and 90),
  city_lon double precision check (city_lon between -180 and 180),
  reminder_time time,
  check (num_nulls(city_name, city_lat, city_lon) in (0, 3))
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null
    check (category in ('top', 'bottom', 'one_piece', 'outer', 'shoes', 'accessory')),
  color text not null check (
    color in (
      'black', 'white', 'grey', 'beige', 'brown', 'navy', 'blue',
      'green', 'yellow', 'orange', 'red', 'pink', 'purple', 'multicolour'
    )
  ),
  warmth text not null check (warmth in ('light', 'medium', 'warm')),
  occasions text[] not null check (
    cardinality(occasions) >= 1 and occasions <@ array['work', 'casual', 'formal', 'sport']
  ),
  brand text,
  price numeric(12, 2) check (price >= 0),
  purchase_date date,
  notes text,
  original_photo_path text not null check (original_photo_path <> ''),
  cutout_photo_path text check (cutout_photo_path <> ''),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

create table public.outfits (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

create table public.outfit_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users (id) on delete cascade,
  outfit_id uuid not null,
  item_id uuid not null,
  unique (outfit_id, item_id),
  foreign key (outfit_id, user_id) references public.outfits (id, user_id) on delete cascade,
  foreign key (item_id, user_id) references public.items (id, user_id)
);

create table public.wear_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users (id) on delete cascade,
  worn_on date not null,
  outfit_id uuid,
  source text not null check (source in ('suggestion', 'outfit', 'manual')),
  unique (id, user_id),
  foreign key (outfit_id, user_id) references public.outfits (id, user_id)
    on delete set null (outfit_id)
);

create table public.wear_log_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users (id) on delete cascade,
  wear_log_id uuid not null,
  item_id uuid not null,
  unique (wear_log_id, item_id),
  foreign key (wear_log_id, user_id) references public.wear_logs (id, user_id) on delete cascade,
  foreign key (item_id, user_id) references public.items (id, user_id)
);

create table public.suggestion_feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users (id) on delete cascade,
  item_ids uuid[] not null
    check (cardinality(item_ids) >= 1 and array_position(item_ids, null) is null),
  action text not null check (action in ('worn', 'saved', 'skipped')),
  occasion text not null check (occasion in ('work', 'casual', 'formal', 'sport'))
);

create index on public.items (user_id, created_at desc, id desc);
create index on public.outfits (user_id, created_at desc, id desc);
create index on public.wear_logs (user_id, worn_on desc, id desc);
create index on public.suggestion_feedback (user_id, created_at desc);
create index on public.outfit_items (item_id);
create index on public.wear_log_items (item_id);

alter table public.profiles enable row level security;
alter table public.items enable row level security;
alter table public.outfits enable row level security;
alter table public.outfit_items enable row level security;
alter table public.wear_logs enable row level security;
alter table public.wear_log_items enable row level security;
alter table public.suggestion_feedback enable row level security;

revoke all on
  public.profiles,
  public.items,
  public.outfits,
  public.outfit_items,
  public.wear_logs,
  public.wear_log_items,
  public.suggestion_feedback
from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']);

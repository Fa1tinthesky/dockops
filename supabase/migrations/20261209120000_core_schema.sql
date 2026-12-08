-- Core tables. Status columns are enums: a typo fails at write time instead of surfacing in a report weeks later.
-- Ids are bigint identities: readable (DO-10482), sortable, and nothing outside the database generates them.

create type item_status as enum ('in_stock', 'reserved', 'sold', 'withdrawn');
create type order_status as enum (
  'received', 'listed', 'reserved', 'picked', 'packed', 'shipped', 'delivered', 'exception'
);
create type shipment_status as enum (
  'label_created', 'in_transit', 'out_for_delivery', 'delivered', 'exception'
);
create type audit_status as enum ('proposed', 'approved', 'rejected', 'executed');

-- ISBN-13 checksum: digits weighted 1,3,1,3,... must sum to a multiple of 10.
create function isbn13_valid(isbn text) returns boolean
language sql immutable strict as $$
  select isbn ~ '^97[89][0-9]{10}$'
     and (select sum(substr(isbn, i, 1)::int * case when i % 2 = 0 then 3 else 1 end)
          from generate_series(1, 13) as i) % 10 = 0
$$;

create function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create table items (
  id bigint generated always as identity primary key,
  isbn text check (isbn13_valid(isbn)), -- null for pre-ISBN books (roughly pre-1970), entered by hand
  title text not null check (title <> ''),
  authors text[] not null default '{}',
  condition smallint not null check (condition between 1 and 4), -- 1 like new, 2 very good, 3 good, 4 acceptable
  shelf text not null check (shelf ~ '^[A-Z]-[0-9]{2}-[0-9]$'), -- aisle-bay-level, e.g. B-07-3; sorts correctly as text
  price_cents integer not null check (price_cents >= 0), -- CZK, in haléře
  status item_status not null default 'in_stock',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index items_isbn_idx on items (isbn);
create index items_shelf_idx on items (shelf);

create table orders (
  id bigint generated always as identity (start with 10001) primary key,
  status order_status not null default 'received',
  previous_status order_status, -- maintained by the state machine trigger; requeue returns here
  customer_name text not null check (customer_name <> ''),
  address jsonb not null check (jsonb_typeof(address) = 'object'),
  idempotency_key text unique, -- a retried POST /orders returns the first result instead of a duplicate
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_status_idx on orders (status);

create table order_items (
  order_id bigint not null references orders on delete cascade,
  item_id bigint not null references items,
  primary key (order_id, item_id),
  unique (item_id) -- a physical copy can be in one order only
);

create table shipments (
  id bigint generated always as identity primary key,
  order_id bigint not null unique references orders, -- shortcut: one parcel per order; drop unique for split shipments
  carrier text not null check (carrier <> ''),
  tracking_no text not null check (tracking_no <> ''),
  status shipment_status not null default 'label_created',
  last_event_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (carrier, tracking_no)
);
create index shipments_status_last_event_idx on shipments (status, last_event_at); -- stuck-parcel query

create table tracking_events (
  id bigint generated always as identity primary key,
  shipment_id bigint not null references shipments on delete cascade,
  code text not null check (code <> ''),
  occurred_at timestamptz not null,
  payload jsonb not null default '{}' check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now(),
  unique (shipment_id, code, occurred_at) -- a retried carrier webhook is a no-op, not a duplicate event
);
create index tracking_events_timeline_idx on tracking_events (shipment_id, occurred_at);

create table agent_audit (
  id bigint generated always as identity primary key,
  actor text not null check (actor <> ''),
  tool text not null check (tool <> ''),
  input jsonb not null default '{}',
  output jsonb,
  status audit_status not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index agent_audit_status_idx on agent_audit (status, created_at);

create trigger items_updated_at before update on items
  for each row execute function set_updated_at();
create trigger orders_updated_at before update on orders
  for each row execute function set_updated_at();
create trigger shipments_updated_at before update on shipments
  for each row execute function set_updated_at();
create trigger agent_audit_updated_at before update on agent_audit
  for each row execute function set_updated_at();

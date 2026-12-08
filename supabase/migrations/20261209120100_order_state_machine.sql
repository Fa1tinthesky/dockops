-- Order state machine, enforced by the database so no client (API, agent, psql session) can skip a step.
--   received -> listed -> reserved -> picked -> packed -> shipped -> delivered
--   any state -> exception; exception -> the state it came from (requeue)
-- "listed" means the order is validated and queued, waiting for stock to be reserved.
-- The TS module in apps/web mirrors this table; a test keeps the two in sync (step 3).

create table order_transitions (
  from_status order_status not null,
  to_status order_status not null,
  primary key (from_status, to_status)
);

insert into order_transitions (from_status, to_status) values
  ('received', 'listed'),
  ('listed', 'reserved'),
  ('reserved', 'picked'),
  ('picked', 'packed'),
  ('packed', 'shipped'),
  ('shipped', 'delivered');

insert into order_transitions (from_status, to_status)
select s, 'exception' from unnest(enum_range(null::order_status)) as s where s <> 'exception';

-- Requeue depends on the row (where the order came from), so it is checked here rather than stored in the table.
-- Errors use SQLSTATE check_violation (23514) so the API can map them to a 409 without parsing messages.
create function enforce_order_transition() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'received' then
      raise exception 'new orders start at received, not %', new.status
        using errcode = 'check_violation';
    end if;
    new.previous_status := null;
    return new;
  end if;

  if new.status = old.status then
    new.previous_status := old.previous_status; -- only a transition may move it, so it cannot be forged
    return new;
  end if;

  if old.status = 'exception' then
    if new.status is distinct from old.previous_status then
      raise exception 'requeue must return order % to %, not %', old.id, old.previous_status, new.status
        using errcode = 'check_violation';
    end if;
    new.previous_status := null;
    return new;
  end if;

  if not exists (
    select 1 from order_transitions where from_status = old.status and to_status = new.status
  ) then
    raise exception 'illegal transition for order %: % -> %', old.id, old.status, new.status
      using errcode = 'check_violation';
  end if;

  new.previous_status := case when new.status = 'exception' then old.status end;
  return new;
end $$;

create trigger orders_enforce_transition before insert or update on orders
  for each row execute function enforce_order_transition();

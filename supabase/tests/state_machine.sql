-- Order state machine and table constraints. Each block raises on the first failure; psql stops there.

begin; -- everything below rolls back, so the file leaves no rows behind

create function pg_temp.new_order() returns bigint
language sql as $$
  insert into orders (customer_name, address) values ('State Machine Test', '{}') returning id
$$;

-- Walks an order forward along the happy path until it reaches target.
create function pg_temp.walk_to(o bigint, target order_status) returns void
language plpgsql as $$
declare
  path order_status[] := array['listed', 'reserved', 'picked', 'packed', 'shipped', 'delivered'];
  s order_status;
begin
  if target = 'received' then return; end if;
  foreach s in array path loop
    update orders set status = s where id = o;
    exit when s = target;
  end loop;
end $$;

-- Asserts that sql fails with check_violation (23514), the code the API maps to 409.
create function pg_temp.expect_rejected(sql text, why text) returns void
language plpgsql as $$
begin
  execute sql;
  raise exception 'expected rejection: %', why;
exception when check_violation then
  null;
end $$;

do $$
declare o bigint := pg_temp.new_order();
begin
  perform pg_temp.walk_to(o, 'delivered');
  assert (select status from orders where id = o) = 'delivered', 'happy path reaches delivered';
end $$;

do $$
declare o bigint := pg_temp.new_order();
begin
  perform pg_temp.expect_rejected(
    $q$insert into orders (customer_name, address, status) values ('x', '{}', 'shipped')$q$,
    'a new order must start at received');
  perform pg_temp.expect_rejected(format('update orders set status = %L where id = %s', 'shipped', o),
    'received -> shipped skips steps');
  perform pg_temp.walk_to(o, 'packed');
  perform pg_temp.expect_rejected(format('update orders set status = %L where id = %s', 'picked', o),
    'packed -> picked goes backwards');
end $$;

-- Every state can go to exception, and requeue returns only to the state it came from.
do $$
declare
  s order_status;
  o bigint;
begin
  foreach s in array array['received', 'listed', 'reserved', 'picked', 'packed', 'shipped', 'delivered']::order_status[] loop
    o := pg_temp.new_order();
    perform pg_temp.walk_to(o, s);
    update orders set status = 'exception' where id = o;
    assert (select previous_status from orders where id = o) = s, format('exception remembers %s', s);

    perform pg_temp.expect_rejected(
      format('update orders set status = %L where id = %s',
             case when s = 'delivered' then 'received' else 'delivered' end, o),
      format('requeue from exception must return to %s', s));

    update orders set status = s where id = o;
    assert (select previous_status from orders where id = o) is null, 'requeue clears previous_status';
  end loop;
end $$;

-- previous_status is written only by the trigger, so a client cannot redirect a requeue.
do $$
declare o bigint := pg_temp.new_order();
begin
  perform pg_temp.walk_to(o, 'picked');
  update orders set status = 'exception' where id = o;
  update orders set previous_status = 'delivered' where id = o;
  assert (select previous_status from orders where id = o) = 'picked', 'previous_status cannot be forged';
  perform pg_temp.expect_rejected(format('update orders set status = %L where id = %s', 'delivered', o),
    'forged requeue target is still rejected');
end $$;

do $$
begin
  assert (select count(*) from order_transitions) = 13, '6 forward steps + 7 ways into exception';
end $$;

-- Constraints at the trust boundary.
do $$
begin
  perform pg_temp.expect_rejected(
    $q$insert into items (isbn, title, condition, shelf, price_cents) values ('9780306406158', 'Bad checksum', 1, 'A-01-1', 100)$q$,
    'ISBN-13 checksum');
  perform pg_temp.expect_rejected(
    $q$insert into items (title, condition, shelf, price_cents) values ('Grade five', 5, 'A-01-1', 100)$q$,
    'condition is 1-4');
  perform pg_temp.expect_rejected(
    $q$insert into items (title, condition, shelf, price_cents) values ('Bad shelf', 1, 'shelf 3', 100)$q$,
    'shelf format');
  perform pg_temp.expect_rejected(
    $q$insert into items (title, condition, shelf, price_cents) values ('Negative', 1, 'A-01-1', -1)$q$,
    'price is not negative');
  perform pg_temp.expect_rejected(
    $q$insert into orders (customer_name, address) values ('x', '[]')$q$,
    'address is a JSON object');
  insert into items (title, condition, shelf, price_cents) values ('Pre-ISBN book', 3, 'A-01-1', 100);
end $$;

rollback;

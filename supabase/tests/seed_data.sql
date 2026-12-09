-- The seed delivers what later steps rely on: every order state, three stuck parcels, consistent stock.

do $$
declare
  n_items int := (select count(*) from items);
begin
  assert n_items between 180 and 240, format('about 200 items, got %s', n_items);
  assert (select count(*) from items where isbn is null) >= 3, 'some pre-ISBN books';
  assert (select count(*) from orders) = 50, '50 orders';
  assert (select count(distinct status) from orders) = 8, 'every order state is present';
  assert (select count(*) from orders where status = 'exception') = 3, 'three exceptions';

  assert (
    select count(*) from shipments s join orders o on o.id = s.order_id
    where o.status = 'shipped' and s.status = 'in_transit' and s.last_event_at < now() - interval '72 hours'
  ) = 3, 'three stuck parcels (no scan for over 72h)';

  -- services/tracker reads a parcel's fate from its last digit; 0 keeps it stuck.
  assert not exists (
    select 1 from shipments s join orders o on o.id = s.order_id
    where o.status = 'shipped'
      and (s.last_event_at < now() - interval '72 hours') <> (substring(s.tracking_no from '([0-9])[A-Z]*$') = '0')
  ), 'the stuck parcels, and only they, end in 0';

  assert not exists (
    select 1 from orders o where not exists (select 1 from order_items oi where oi.order_id = o.id)
  ), 'every order has at least one item';

  assert not exists (
    select 1 from orders o
    where coalesce(o.previous_status, o.status) in ('shipped', 'delivered')
      and not exists (select 1 from shipments s where s.order_id = o.id)
  ), 'every shipped order has a parcel';

  -- Stock follows the order: in stock until reserved, reserved until shipped, then sold.
  assert not exists (
    select 1
    from order_items oi
    join orders o on o.id = oi.order_id
    join items i on i.id = oi.item_id
    where i.status <> case
      when coalesce(o.previous_status, o.status) in ('received', 'listed') then 'in_stock'
      when coalesce(o.previous_status, o.status) in ('reserved', 'picked', 'packed') then 'reserved'
      else 'sold'
    end::item_status
  ), 'item status matches its order';
end $$;

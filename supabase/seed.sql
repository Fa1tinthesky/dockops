-- Demo data for local dev, screenshots and the e2e test. Every customer and address here is synthetic.
-- Books are real titles; each ISBN was checked against the Open Library Books API when this file was written.
-- Deterministic: setseed() fixes random(), so every reset yields the same rows (timestamps are relative to now()).
-- Orders reach their states through the state machine trigger, never by inserting a final status.

do $$
begin
  if exists (select 1 from items) or exists (select 1 from orders) then
    raise exception 'seed expects an empty database: run make db-reset';
  end if;
  perform setseed(0.42);
end $$;

create temp table seed_books (isbn text, title text, authors text[]);

insert into seed_books (isbn, title, authors) values
  ('9781627652513', 'Never Let Me Go', array['Kazuo Ishiguro']),
  ('9781513265964', 'Middlemarch', array['George Eliot']),
  ('9789734668465', 'Sapiens', array['Yuval Noah Harari']),
  ('9780441007318', 'The Left Hand of Darkness', array['Ursula K. Le Guin']),
  ('9781473226814', 'A Wizard of Earthsea', array['Ursula K. Le Guin']),
  ('9789606232237', 'Dune', array['Frank Herbert']),
  ('9789758240388', 'Gödel, Escher, Bach', array['Douglas Hofstadter']),
  ('9789734649730', 'Stoner', array['John Williams']),
  ('9784087603514', 'The Unbearable Lightness of Being', array['Milan Kundera']),
  ('9781299883734', 'Too Loud a Solitude', array['Bohumil Hrabal']),
  ('9781774640319', 'War with the Newts', array['Karel Čapek']),
  ('9781517636562', 'Pride and Prejudice', array['Jane Austen']),
  ('9798498744490', 'Jane Eyre', array['Charlotte Brontë']),
  ('9781535440356', 'Wuthering Heights', array['Emily Brontë']),
  ('9781091735101', 'Animal Farm', array['George Orwell']),
  ('9780062696120', 'Brave New World', array['Aldous Huxley']),
  ('9798589375954', 'The Great Gatsby', array['F. Scott Fitzgerald']),
  ('9780099419785', 'To Kill a Mockingbird', array['Harper Lee']),
  ('9780553104073', 'The Catcher in the Rye', array['J. D. Salinger']),
  ('9781481518468', 'One Hundred Years of Solitude', array['Gabriel García Márquez']),
  ('9781290761895', 'Crime and Punishment', array['Fyodor Dostoevsky']),
  ('9798519937580', 'The Brothers Karamazov', array['Fyodor Dostoevsky']),
  ('9783734508653', 'Anna Karenina', array['Leo Tolstoy']),
  ('9780436241321', 'The Trial', array['Franz Kafka']),
  ('9781398855953', 'The Castle', array['Franz Kafka']),
  ('9781535535830', 'Thinking, Fast and Slow', array['Daniel Kahneman']),
  ('9780132119177', 'The Pragmatic Programmer', array['Andrew Hunt', 'David Thomas']),
  ('9780070004221', 'Structure and Interpretation of Computer Programs', array['Harold Abelson', 'Gerald Jay Sussman']),
  ('9780132119160', 'The Mythical Man-Month', array['Frederick P. Brooks Jr.']),
  ('9780136083252', 'Clean Code', array['Robert C. Martin']),
  ('9781491903117', 'Designing Data-Intensive Applications', array['Martin Kleppmann']),
  ('9780063417069', 'The Hobbit', array['J. R. R. Tolkien']),
  ('9781461836148', 'The Fellowship of the Ring', array['J. R. R. Tolkien']),
  ('9780380231683', 'Foundation', array['Isaac Asimov']),
  ('9780441569595', 'Neuromancer', array['William Gibson']),
  ('9781535185554', 'The Hitchhiker''s Guide to the Galaxy', array['Douglas Adams']),
  ('9780886464950', 'Slaughterhouse-Five', array['Kurt Vonnegut']),
  ('9780517017449', 'Beloved', array['Toni Morrison']),
  ('9781429405300', 'The Road', array['Cormac McCarthy']),
  ('9780007509775', 'Wolf Hall', array['Hilary Mantel']),
  ('9780606297738', 'Atonement', array['Ian McEwan']),
  ('9780156439619', 'If on a Winter''s Night a Traveler', array['Italo Calvino']),
  ('9780436203916', 'Invisible Cities', array['Italo Calvino']),
  ('9781784877996', 'Norwegian Wood', array['Haruki Murakami']),
  ('9781529024043', 'Siddhartha', array['Hermann Hesse']),
  ('9780553238129', 'Steppenwolf', array['Hermann Hesse']),
  ('9789582701048', 'Lolita', array['Vladimir Nabokov']),
  ('9781413518979', 'Moby-Dick', array['Herman Melville']),
  ('9781490333861', 'Frankenstein', array['Mary Shelley']),
  ('9781647985189', 'Dracula', array['Bram Stoker']),
  ('9780553173253', 'A Brief History of Time', array['Stephen Hawking']),
  ('9788535929881', 'Cosmos', array['Carl Sagan']),
  ('9781586638634', 'Guns, Germs, and Steel', array['Jared Diamond']),
  ('9781280870170', 'The Selfish Gene', array['Richard Dawkins']),
  ('9780395166116', 'Silent Spring', array['Rachel Carson']),
  ('9780898454260', 'The Old Man and the Sea', array['Ernest Hemingway']),
  ('9798681288923', 'Of Mice and Men', array['John Steinbeck']),
  -- Pre-ISBN Czech editions (before ~1970): no ISBN, entered by hand at intake.
  (null, 'Babička', array['Božena Němcová']),
  (null, 'R.U.R.', array['Karel Čapek']),
  (null, 'Krakatit', array['Karel Čapek']),
  (null, 'Saturnin', array['Zdeněk Jirotka']),
  (null, 'Bylo nás pět', array['Karel Poláček']),
  (null, 'Osudy dobrého vojáka Švejka za světové války', array['Jaroslav Hašek']),
  (null, 'Spalovač mrtvol', array['Ladislav Fuks']),
  (null, 'Žert', array['Milan Kundera'])
;

-- 1-5 copies per title, shelved together, priced by condition (1 like new ... 4 acceptable).
with shelved as (
  select b.*,
         chr(65 + floor(random() * 6)::int) || '-' || lpad((1 + floor(random() * 12))::int::text, 2, '0')
           || '-' || (1 + floor(random() * 5))::int as shelf,
         150 + floor(random() * 31)::int * 10 as base_czk,
         1 + floor(random() * 5)::int as copies
  from seed_books b
)
insert into items (isbn, title, authors, condition, shelf, price_cents)
select s.isbn, s.title, s.authors, c.condition, s.shelf,
       (round(s.base_czk * (1.15 - 0.15 * c.condition) / 10) * 10 * 100)::int
from shelved s
cross join lateral (
  select 1 + floor(random() * 4)::int as condition from generate_series(1, s.copies)
) c;

-- Appends tracking events at a fixed cadence and sets the shipment's status from the last one.
create function pg_temp.add_events(sid bigint, codes text[], first_at timestamptz, step interval)
returns void language plpgsql as $$
declare
  i int;
  at timestamptz;
begin
  for i in 1 .. array_length(codes, 1) loop
    at := first_at + step * (i - 1);
    insert into tracking_events (shipment_id, code, occurred_at, payload)
    values (sid, codes[i], at, jsonb_build_object('source', 'seed'));
  end loop;
  update shipments
  set last_event_at = at,
      status = case codes[array_length(codes, 1)]
                 when 'label_created' then 'label_created'
                 when 'out_for_delivery' then 'out_for_delivery'
                 when 'delivered' then 'delivered'
                 when 'address_unknown' then 'exception'
                 else 'in_transit'
               end::shipment_status
  where id = sid;
end $$;

-- 50 orders, oldest first. "exception:<state>" walks to <state>, then fails into exception from there.
do $$
declare
  plan text[] := array_fill('delivered'::text, array[9])
              || array['exception:shipped', 'exception:picked', 'exception:shipped']
              || array_fill('shipped:stuck'::text, array[3])
              || array_fill('shipped'::text, array[7])
              || array_fill('packed'::text, array[5])
              || array_fill('picked'::text, array[5])
              || array_fill('reserved'::text, array[6])
              || array_fill('listed'::text, array[6])
              || array_fill('received'::text, array[6]);
  path order_status[] := array['received', 'listed', 'reserved', 'picked', 'packed', 'shipped', 'delivered'];
  names text[] := array[
    'Marta Nováková', 'Jide Okafor', 'Anna Fischer', 'Lukáš Svoboda', 'Ritu Patel', 'Tomáš Král',
    'Hana Dvořáková', 'Owen Hughes', 'Petra Černá', 'Martin Procházka', 'Eliška Veselá', 'Jakub Horák',
    'Tereza Němcová', 'David Kučera', 'Lucie Marková', 'Ondřej Pokorný', 'Kateřina Benešová',
    'Filip Růžička', 'Sarah Mitchell', 'James O''Connor', 'Mei Lin', 'Lars Eriksen', 'Zuzana Kolářová',
    'Vojtěch Beneš', 'Klára Šimková', 'Adam Fiala', 'Barbora Sedláčková', 'Matěj Zeman', 'Emma Wright',
    'Daniel Hájek'];
  cities text[] := array['Praha', 'Brno', 'Ostrava', 'Plzeň', 'Olomouc', 'Liberec', 'České Budějovice',
                         'Hradec Králové', 'Pardubice', 'Zlín'];
  postcodes text[] := array['110 00', '602 00', '702 00', '301 00', '779 00', '460 01', '370 01',
                            '500 02', '530 02', '760 01'];
  streets text[] := array['Lipová', 'Husova', 'Nádražní', 'Školní', 'Zahradní', 'Palackého', 'Masarykova',
                          'Komenského', 'Sokolská', 'Krátká'];
  carriers text[] := array['PPL', 'DPD', 'GLS', 'Zásilkovna', 'Česká pošta'];
  i int;
  step int;
  kind text;
  target order_status;
  via order_status;
  city int;
  carrier text;
  created timestamptz;
  shipped_at timestamptz;
  o bigint;
  sid bigint;
begin
  for i in 1 .. array_length(plan, 1) loop
    target := split_part(plan[i], ':', 1)::order_status;
    kind := split_part(plan[i], ':', 2);
    via := case when target = 'exception' then kind::order_status else target end;

    created := now() - case
      when target = 'delivered' then interval '10 days' + random() * interval '15 days'
      when target = 'exception' then interval '7 days' + random() * interval '5 days'
      when kind = 'stuck' then interval '7 days' + random() * interval '1 day'
      when target = 'shipped' then interval '2 days' + random() * interval '2 days'
      when target = 'packed' then interval '1 day' + random() * interval '1 day'
      when target in ('picked', 'reserved') then interval '6 hours' + random() * interval '18 hours'
      else random() * interval '12 hours'
    end;

    city := 1 + floor(random() * array_length(cities, 1))::int;
    insert into orders (customer_name, address, idempotency_key, created_at)
    values (
      names[1 + (i * 7) % array_length(names, 1)],
      jsonb_build_object(
        'street', streets[1 + floor(random() * array_length(streets, 1))::int] || ' ' || (1 + floor(random() * 80))::int,
        'city', cities[city], 'postal_code', postcodes[city], 'country', 'CZ'),
      'seed-' || i,
      created)
    returning id into o;

    -- 1-3 copies that are still in stock and not already in another order.
    insert into order_items (order_id, item_id)
    select o, it.id from items it
    where it.status = 'in_stock' and not exists (select 1 from order_items oi where oi.item_id = it.id)
    order by random()
    limit 1 + floor(random() * 3)::int;

    for step in 2 .. array_position(path, via) loop
      update orders set status = path[step] where id = o;
      if path[step] = 'reserved' then
        update items set status = 'reserved' where id in (select item_id from order_items where order_id = o);
      elsif path[step] = 'shipped' then
        update items set status = 'sold' where id in (select item_id from order_items where order_id = o);
        carrier := carriers[1 + i % array_length(carriers, 1)];
        -- The tracker simulation reads a parcel's fate from the last digit of its tracking number
        -- (0 stuck, 1 failed delivery, 2-9 delivered; services/tracker/cmd/tracker/sim.go), so the
        -- stuck three keep a 0 and stay stuck, and the parcels still moving get delivered.
        insert into shipments (order_id, carrier, tracking_no)
        values (o, carrier, regexp_replace(case carrier
          when 'Česká pošta' then 'DR' || lpad(floor(random() * 1e9)::bigint::text, 9, '0') || 'CZ'
          when 'Zásilkovna' then 'Z' || lpad(floor(random() * 1e10)::bigint::text, 10, '0')
          when 'DPD' then lpad(floor(random() * 1e14)::bigint::text, 14, '0')
          else lpad(floor(random() * 1e11)::bigint::text, 11, '0')
        end, '[0-9]([A-Z]*)$', case when kind = 'stuck' then '0' else (2 + floor(random() * 8))::int::text end || '\1'))
        returning id into sid;
      end if;
    end loop;

    if via in ('shipped', 'delivered') then
      shipped_at := created + interval '12 hours';
      if target = 'delivered' then
        perform pg_temp.add_events(sid,
          array['label_created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered'],
          shipped_at, interval '9 hours');
      elsif target = 'exception' then
        perform pg_temp.add_events(sid,
          array['label_created', 'picked_up', 'in_transit', 'address_unknown'], shipped_at, interval '10 hours');
      else
        -- Still moving; the "stuck" three were last scanned 5-7 days ago, the rest within the last 3 days.
        perform pg_temp.add_events(sid, array['label_created', 'picked_up', 'in_transit'],
          shipped_at, interval '9 hours');
      end if;
    end if;

    if target = 'exception' then
      update orders set status = 'exception' where id = o;
    end if;
  end loop;
end $$;

drop table seed_books;

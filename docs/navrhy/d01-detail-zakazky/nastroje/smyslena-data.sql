-- Smyšlená data pro snímky „před" (D01). Jen lokální DB.
\set ON_ERROR_STOP on
create temp table u as select id, name from users;
create or replace function pg_temp.uid(n text) returns uuid language sql as $$ select id from users where name = n $$;
create or replace function pg_temp.sub(n text) returns record language sql as $$ select id, product_type_id, current_definition_id from subcategories where name like n || '%' $$;

do $$
declare
  jakub uuid := (select id from users where name='Jakub Svoboda');
  marek uuid := (select id from users where name='Marek Konderla');
  sel record; esd record; pl record;
  c uuid; o uuid; r1 uuid; r2 uuid; r3 uuid; i int;
  p_sel jsonb := '{"sirka":1180,"vyska":1420,"barva_profilu":"Bílá 9003","ral":"","sitovina":"Standard","barva_sitoviny":"Černá","typ_uchyceni":"STANDARD","delka_kartacku":0,"kartacek_lepeni":"Ne","orez_sirka":"0","orez_vyska":"0"}';
begin
  select id, product_type_id, current_definition_id into sel from subcategories where name like 'Jack West · SEL 15%';
  select id, product_type_id, current_definition_id into esd from subcategories where name like 'Jack West · ESD%';
  select id, product_type_id, current_definition_id into pl from subcategories where name like 'Jack West · Plissé%';

  -- 1) K zaměření, přidělená Jakubovi, s poznámkou
  insert into contacts (name, phone, place, created_by, assignee_ids) values ('Ukázka Vesecká', '+420 700 100 201', 'Mělník', marek, array[jakub]) returning id into c;
  insert into orders (contact_id, phase, kind, assignee_ids, measured_at, measured_time, created_by, customer_name, customer_phone, customer_email, addr_montaz, price_montage, note)
  values (c, 'k_zamereni', 'nova', array[jakub], '2026-12-09', '09:30', marek, 'Ukázka Vesecká', '+420 700 100 201', 'ukazka.vesecka@example.cz', 'Smyšlená 12, 276 01 Mělník', '2 400', 'Zákaznice chce sítě i do střešního okna, změřit obě. Zvonek nefunguje – volat.') returning id into o;
  insert into rooms (order_id, name, position) values (o, 'Obývák', 1) returning id into r1;
  insert into rooms (order_id, name, position) values (o, 'Ložnice', 2) returning id into r2;
  insert into items (order_id, room_id, product_type_id, subcategory_id, form_definition_id, params, note, position, kind)
  values (o, r1, sel.product_type_id, sel.id, sel.current_definition_id, p_sel, '', 1, 'config'),
         (o, r1, sel.product_type_id, sel.id, sel.current_definition_id, p_sel || '{"sirka":860,"vyska":1420}', '', 2, 'config'),
         (o, r2, sel.product_type_id, sel.id, sel.current_definition_id, p_sel || '{"sirka":1000,"vyska":1250}', 'Kliku má vysoko', 1, 'config');

  -- 2) K nacenění, 14 položek, cena práce
  insert into contacts (name, phone, place, created_by, assignee_ids) values ('Ukázkový dům Lipová', '+420 700 100 302', 'Kolín', marek, array[jakub]) returning id into c;
  insert into orders (contact_id, phase, kind, assignee_ids, measured_at, measured_time, created_by, customer_name, customer_phone, customer_email, addr_montaz, price_montage, price_customer, note)
  values (c, 'k_naceneni', 'nova', array[jakub], '2026-12-02', '14:00', marek, 'Ukázkový dům Lipová', '+420 700 100 302', 'sprava@example.cz', 'Lipová 1, 280 02 Kolín', '9 800', '', 'Fakturovat na SVJ. Montáž až po malování (cca od 15. 1.).') returning id into o;
  insert into rooms (order_id, name, position) values (o, 'Byt 1', 1) returning id into r1;
  insert into rooms (order_id, name, position) values (o, 'Byt 2', 2) returning id into r2;
  insert into rooms (order_id, name, position) values (o, 'Společné prostory', 3) returning id into r3;
  for i in 1..5 loop
    insert into items (order_id, room_id, product_type_id, subcategory_id, form_definition_id, params, note, position, kind)
    values (o, r1, sel.product_type_id, sel.id, sel.current_definition_id, p_sel || jsonb_build_object('sirka', 900 + i*40), '', i, 'config');
  end loop;
  for i in 1..5 loop
    insert into items (order_id, room_id, product_type_id, subcategory_id, form_definition_id, params, note, position, kind)
    values (o, r2, esd.product_type_id, esd.id, esd.current_definition_id, '{}'::jsonb, '', i, 'config');
  end loop;
  for i in 1..4 loop
    insert into items (order_id, room_id, product_type_id, subcategory_id, form_definition_id, params, note, position, kind)
    values (o, r3, pl.product_type_id, pl.id, pl.current_definition_id, '{}'::jsonb, '', i, 'config');
  end loop;

  -- 3) K montáži bez termínu montáže
  insert into contacts (name, phone, place, created_by, assignee_ids) values ('Ukázka Horáček', '+420 700 100 403', 'Nymburk', marek, array[jakub]) returning id into c;
  insert into orders (contact_id, phase, kind, assignee_ids, measured_at, created_by, customer_name, customer_phone, customer_email, addr_montaz, price_montage, price_customer, term_dodani, order_no, note)
  values (c, 'k_montazi', 'nova', array[jakub], '2026-11-20', marek, 'Ukázka Horáček', '+420 700 100 403', 'horacek@example.cz', 'Vzorová 7, 288 02 Nymburk', '3 600', '28 450', '2026-12-18', 'Z-2026-118', '') returning id into o;
  insert into rooms (order_id, name, position) values (o, 'Kuchyň', 1) returning id into r1;
  insert into items (order_id, room_id, product_type_id, subcategory_id, form_definition_id, params, note, position, kind)
  values (o, r1, sel.product_type_id, sel.id, sel.current_definition_id, p_sel, '', 1, 'config'),
         (o, r1, esd.product_type_id, esd.id, esd.current_definition_id, '{}'::jsonb, '', 2, 'config');
  insert into order_dodani (order_id, dodavatel, term) values (o, 'jackwest', '2026-12-18');

  -- 4) K montáži s termínem
  insert into contacts (name, phone, place, created_by, assignee_ids) values ('Ukázka Benešová', '+420 700 100 504', 'Brandýs', marek, array[jakub]) returning id into c;
  insert into orders (contact_id, phase, kind, assignee_ids, measured_at, created_by, customer_name, customer_phone, customer_email, addr_montaz, price_montage, price_customer, term_dodani, term_montaz, order_no, note)
  values (c, 'k_montazi', 'oprava', array[jakub], '2026-11-18', marek, 'Ukázka Benešová', '+420 700 100 504', 'benesova@example.cz', 'Fiktivní 3, 250 01 Brandýs', '1 500', '6 900', '2026-12-10', '2026-12-14', 'Z-2026-121', 'Pes na zahradě, zazvonit dvakrát.') returning id into o;
  insert into rooms (order_id, name, position) values (o, 'Terasa', 1) returning id into r1;
  insert into items (order_id, room_id, product_type_id, subcategory_id, form_definition_id, params, note, position, kind)
  values (o, r1, sel.product_type_id, sel.id, sel.current_definition_id, p_sel, '', 1, 'config');
  insert into order_dodani (order_id, dodavatel, term) values (o, 'jackwest', '2026-12-10');

  -- 5) Zrušená s důvodem a poznámkou
  insert into contacts (name, phone, place, created_by, assignee_ids) values ('Ukázka Dvořák', '+420 700 100 605', 'Kladno', marek, array[jakub]) returning id into c;
  insert into orders (contact_id, phase, kind, assignee_ids, measured_at, created_by, customer_name, customer_phone, customer_email, addr_montaz, price_montage, price_customer, cancelled_reason, note)
  values (c, 'zruseno', 'nova', array[jakub], '2026-11-25', marek, 'Ukázka Dvořák', '+420 700 100 605', '', 'Modelová 21, 272 01 Kladno', '2 000', '14 300', 'Zákazník si to rozmyslel, cena vysoká', 'Ozvat se na jaře, chtěl by jen ložnici.') returning id into o;
  insert into rooms (order_id, name, position) values (o, 'Ložnice', 1) returning id into r1;
  insert into items (order_id, room_id, product_type_id, subcategory_id, form_definition_id, params, note, position, kind)
  values (o, r1, sel.product_type_id, sel.id, sel.current_definition_id, p_sel, '', 1, 'config');
  insert into order_events (order_id, user_id, from_phase, to_phase) values (o, marek, 'k_naceneni', 'zruseno');
end $$;
select o.id, o.phase, o.customer_name from orders o order by created_at;

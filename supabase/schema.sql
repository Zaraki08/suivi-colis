-- Schéma Supabase : suivi de colis (V1). À exécuter dans l'éditeur SQL.
create extension if not exists pgcrypto;

create table admin_profiles(
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null check (role in ('admin','operator')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());

create table countries(
  code char(2) primary key check (code ~ '^[A-Z]{2}$'),
  name_fr text not null);

create table shipments(
  id uuid primary key default gen_random_uuid(),
  tracking_number text not null check (tracking_number ~ '^[A-Z0-9-]{6,32}$'),
  transport_mode text not null check (transport_mode in ('air','sea','road','postal','other')),
  status text not null default 'Enregistré' check (status in ('Enregistré','Pris en charge','En transit','Arrivé à une étape de transit','En cours de livraison','Livré','Retardé','Incident','En attente d''informations','Annulé')),
  origin_name text, origin_city text, origin_country char(2) references countries(code),
  origin_lat numeric check (origin_lat between -90 and 90), origin_lng numeric check (origin_lng between -180 and 180),
  destination_name text, destination_city text, destination_country char(2) references countries(code),
  destination_lat numeric check (destination_lat between -90 and 90), destination_lng numeric check (destination_lng between -180 and 180),
  is_active boolean not null default true,
  internal_notes text,
  deleted_at timestamptz, deleted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create unique index shipments_tn_uq on shipments(upper(tracking_number));

create table tracking_events(
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references shipments(id) on delete cascade,
  event_type text, title text not null check (char_length(title) <= 120),
  description text check (char_length(description) <= 1000),
  occurred_at timestamptz not null,
  location_name text, city text, country char(2) references countries(code),
  latitude numeric check (latitude between -90 and 90), longitude numeric check (longitude between -180 and 180),
  is_public boolean not null default true,
  created_by uuid references auth.users(id) on delete set null, updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index on tracking_events(shipment_id, occurred_at desc);

create table audit_logs(
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null, entity_type text not null, entity_id uuid,
  before_data jsonb, after_data jsonb,
  created_at timestamptz not null default now());
create index on audit_logs(entity_type, entity_id, created_at desc);
create index on audit_logs(actor_id, created_at desc);

create function is_admin() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.admin_profiles where user_id=auth.uid() and is_active) $$;
revoke all on function is_admin() from public, anon; grant execute on function is_admin() to authenticated;

alter table admin_profiles enable row level security;
alter table shipments enable row level security;
alter table tracking_events enable row level security;
alter table audit_logs enable row level security;
alter table countries enable row level security;
create policy countries_read on countries for select to anon, authenticated using (true);
revoke all on admin_profiles, shipments, tracking_events, audit_logs from anon;
create policy ship_admin on shipments for all to authenticated using (is_admin()) with check (is_admin());
create policy evt_admin on tracking_events for all to authenticated using (is_admin()) with check (is_admin());
create policy prof_self on admin_profiles for select to authenticated using (user_id=auth.uid() or is_admin());
create policy audit_read on audit_logs for select to authenticated using (is_admin());

create function audit_trg() returns trigger language plpgsql security definer set search_path='' as $$
declare b jsonb; a jsonb; act text;
begin
  b := case when tg_op<>'INSERT' then to_jsonb(old)-'internal_notes' end;
  a := case when tg_op<>'DELETE' then to_jsonb(new)-'internal_notes' end;
  act := case tg_op when 'INSERT' then 'create' when 'DELETE' then 'delete'
    when 'UPDATE' then case when tg_table_name='shipments' and (a->>'deleted_at') is not null and (b->>'deleted_at') is null then 'soft_delete' else 'update' end end;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,before_data,after_data)
  values(auth.uid(),act,case tg_table_name when 'shipments' then 'shipment' else 'tracking_event' end,coalesce((a->>'id')::uuid,(b->>'id')::uuid),b,a);
  return coalesce(new,old);
end $$;
create trigger a_ship after insert or update or delete on shipments for each row execute function audit_trg();
create trigger a_evt after insert or update or delete on tracking_events for each row execute function audit_trg();

create function get_public_tracking(p_number text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'tracking_number',s.tracking_number,'status',s.status,'transport_mode',s.transport_mode,
    'updated_at',s.updated_at,'origin',concat_ws(', ',s.origin_city,(select c.name_fr from public.countries c where c.code=s.origin_country)),
    'destination',concat_ws(', ',s.destination_city,(select c.name_fr from public.countries c where c.code=s.destination_country)),
    'origin_point',case when s.origin_lat is not null then jsonb_build_array(s.origin_lat,s.origin_lng) end,
    'destination_point',case when s.destination_lat is not null then jsonb_build_array(s.destination_lat,s.destination_lng) end,
    'events',coalesce((select jsonb_agg(jsonb_build_object('title',e.title,'description',e.description,'occurred_at',e.occurred_at,
      'place',concat_ws(', ',e.location_name,e.city,(select c.name_fr from public.countries c where c.code=e.country)),'lat',e.latitude,'lng',e.longitude) order by e.occurred_at asc)
      from public.tracking_events e where e.shipment_id=s.id and e.is_public and e.occurred_at<=now()),'[]'::jsonb))
  from public.shipments s
  where upper(s.tracking_number)=upper(trim(p_number)) and s.deleted_at is null $$;
revoke all on function get_public_tracking(text) from public;
grant execute on function get_public_tracking(text) to anon, authenticated;

-- Pays : ISO 3166-1 alpha-2 (249 codes officiels), noms en français
insert into countries(code,name_fr) values
('AF','Afghanistan'),
('ZA','Afrique du Sud'),
('AL','Albanie'),
('DZ','Algérie'),
('DE','Allemagne'),
('AD','Andorre'),
('AO','Angola'),
('AI','Anguilla'),
('AQ','Antarctique'),
('AG','Antigua-et-Barbuda'),
('SA','Arabie saoudite'),
('AR','Argentine'),
('AM','Arménie'),
('AW','Aruba'),
('AU','Australie'),
('AT','Autriche'),
('AZ','Azerbaïdjan'),
('BS','Bahamas'),
('BH','Bahreïn'),
('BD','Bangladesh'),
('BB','Barbade'),
('BE','Belgique'),
('BZ','Belize'),
('BM','Bermudes'),
('BT','Bhoutan'),
('MM','Birmanie'),
('BO','Bolivie, état plurinational de'),
('BQ','Bonaire, Saint-Eustache et Saba'),
('BA','Bosnie-Herzégovine'),
('BW','Botswana'),
('BN','Brunéi Darussalam'),
('BR','Brésil'),
('BG','Bulgarie'),
('BF','Burkina Faso'),
('BI','Burundi'),
('BY','Bélarus'),
('BJ','Bénin'),
('KH','Cambodge'),
('CM','Cameroun'),
('CA','Canada'),
('CV','Cap-Vert'),
('CL','Chili'),
('CN','Chine'),
('CX','Christmas, Île'),
('CY','Chypre'),
('CC','Cocos (Keeling), Îles'),
('CO','Colombie'),
('KM','Comores'),
('KR','Corée, République de'),
('KP','Corée, République populaire démocratique de'),
('CR','Costa Rica'),
('HR','Croatie'),
('CU','Cuba'),
('CW','Curaçao'),
('CI','Côte d''Ivoire'),
('DK','Danemark'),
('DJ','Djibouti'),
('DM','Dominique'),
('ES','Espagne'),
('EE','Estonie'),
('SZ','Eswatini'),
('FJ','Fidji'),
('FI','Finlande'),
('FR','France'),
('GA','Gabon'),
('GM','Gambie'),
('GH','Ghana'),
('GI','Gibraltar'),
('GD','Grenade'),
('GL','Groënland'),
('GR','Grèce'),
('GP','Guadeloupe'),
('GU','Guam'),
('GT','Guatemala'),
('GG','Guernesey'),
('GN','Guinée'),
('GQ','Guinée Équatoriale'),
('GW','Guinée-Bissau'),
('GY','Guyana'),
('GF','Guyane française'),
('GE','Géorgie'),
('GS','Géorgie du Sud et les îles Sandwich du Sud'),
('HT','Haïti'),
('HN','Honduras'),
('HK','Hong Kong'),
('HU','Hongrie'),
('IN','Inde'),
('ID','Indonésie'),
('IQ','Irak'),
('IR','Iran, République islamique d'''),
('IE','Irlande'),
('IS','Islande'),
('IL','Israël'),
('IT','Italie'),
('JM','Jamaïque'),
('JP','Japon'),
('JE','Jersey'),
('JO','Jordanie'),
('KZ','Kazakhstan'),
('KE','Kenya'),
('KG','Kirghizistan'),
('KI','Kiribati'),
('KW','Koweït'),
('LA','Lao, République démocratique populaire'),
('LS','Lesotho'),
('LV','Lettonie'),
('LB','Liban'),
('LY','Libye'),
('LR','Libéria'),
('LI','Liechtenstein'),
('LT','Lituanie'),
('LU','Luxembourg'),
('MO','Macau'),
('MK','Macédoine du Nord'),
('MG','Madagascar'),
('MY','Malaisie'),
('MW','Malawi'),
('MV','Maldives'),
('ML','Mali'),
('FK','Malouines, Îles (Falkland)'),
('MT','Malte'),
('MA','Maroc'),
('MQ','Martinique'),
('MU','Maurice'),
('MR','Mauritanie'),
('YT','Mayotte'),
('MX','Mexique'),
('FM','Micronésie, États fédérés de'),
('MD','Moldova, République de'),
('MC','Monaco'),
('MN','Mongolie'),
('MS','Montserrat'),
('ME','Monténégro'),
('MZ','Mozambique'),
('NA','Namibie'),
('NR','Nauru'),
('NI','Nicaragua'),
('NE','Niger'),
('NG','Nigeria'),
('NU','Nioue'),
('NO','Norvège'),
('NC','Nouvelle-Calédonie'),
('NZ','Nouvelle-Zélande'),
('NP','Népal'),
('OM','Oman'),
('UG','Ouganda'),
('UZ','Ouzbékistan'),
('PK','Pakistan'),
('PW','Palaos'),
('PS','Palestine, État de'),
('PA','Panama'),
('PG','Papouasie-Nouvelle-Guinée'),
('PY','Paraguay'),
('NL','Pays-Bas'),
('PH','Philippines'),
('PL','Pologne'),
('PF','Polynésie française'),
('PR','Porto Rico'),
('PT','Portugal'),
('PE','Pérou'),
('QA','Qatar'),
('RO','Roumanie'),
('GB','Royaume-Uni'),
('RU','Russie, Fédération de'),
('RW','Rwanda'),
('CF','République centrafricaine'),
('DO','République dominicaine'),
('CG','République du Congo'),
('CD','République démocratique du Congo'),
('RE','Réunion, Île de la'),
('EH','Sahara occidental'),
('BL','Saint-Barthélemy'),
('KN','Saint-Christophe-et-Niévès'),
('SM','Saint-Marin'),
('MF','Saint-Martin (partie française)'),
('SX','Saint-Martin (partie néerlandaise)'),
('PM','Saint-Pierre-et-Miquelon'),
('VA','Saint-Siège (état de la cité du Vatican)'),
('VC','Saint-Vincent-et-les-Grenadines'),
('SH','Sainte-Hélène, Ascension et Tristan da Cunha'),
('LC','Sainte-Lucie'),
('SB','Salomon, Îles'),
('SV','Salvador'),
('WS','Samoa'),
('AS','Samoa américaines'),
('ST','Sao Tomé-et-Principe'),
('RS','Serbie'),
('SC','Seychelles'),
('SL','Sierra Leone'),
('SG','Singapour'),
('SK','Slovaquie'),
('SI','Slovénie'),
('SO','Somalie'),
('SD','Soudan'),
('SS','Soudan du Sud'),
('LK','Sri Lanka'),
('CH','Suisse'),
('SR','Surinam'),
('SE','Suède'),
('SJ','Svalbard et île Jan Mayen'),
('SY','Syrienne, République arabe'),
('SN','Sénégal'),
('TJ','Tadjikistan'),
('TZ','Tanzanie, République unie de'),
('TW','Taïwan, province de Chine'),
('TD','Tchad'),
('CZ','Tchéquie'),
('TF','Terres australes françaises'),
('IO','Territoire britannique de l''océan Indien'),
('TH','Thaïlande'),
('TL','Timor oriental'),
('TG','Togo'),
('TK','Tokelau'),
('TO','Tonga'),
('TT','Trinité-et-Tobago'),
('TN','Tunisie'),
('TM','Turkménistan'),
('TR','Turquie'),
('TV','Tuvalu'),
('UA','Ukraine'),
('UY','Uruguay'),
('VU','Vanuatu'),
('VN','Viêt Nam'),
('VE','Vénézuela, république bolivarienne du'),
('WF','Wallis et Futuna'),
('YE','Yémen'),
('ZM','Zambie'),
('ZW','Zimbabwe'),
('AX','Åland, Îles'),
('EG','Égypte'),
('AE','Émirats arabes unis'),
('EC','Équateur'),
('ER','Érythrée'),
('US','États-Unis'),
('ET','Éthiopie'),
('BV','Île Bouvet'),
('NF','Île Norfolk'),
('IM','Île de Man'),
('KY','Îles Caïmans'),
('CK','Îles Cook'),
('FO','Îles Féroé'),
('HM','Îles Heard-et-MacDonald'),
('MP','Îles Mariannes du Nord'),
('MH','Îles Marshall'),
('PN','Îles Pitcairn'),
('TC','Îles Turques-et-Caïques'),
('VG','Îles Vierges britanniques'),
('VI','Îles Vierges, États-Unis'),
('UM','Îles mineures éloignées des États-Unis')
on conflict (code) do nothing;
-- Numéro de suivi automatique, unique et non devinable.
-- Format : CM-AAAA-XXXX-XXXX (8 caractères aléatoires, sans 0/O/1/I/L pour éviter les confusions).
-- Pour l'allonger (plus sûr), appeler generate_tracking_number(12) ou (16) : longueur multiple de 4.
create or replace function generate_tracking_number(p_len int default 8) returns text
language plpgsql volatile set search_path='' as $$
declare alpha constant text:='23456789ABCDEFGHJKMNPQRSTUVWXYZ'; r text:=''; b bytea; i int; v int;
begin
  if p_len<4 or p_len>16 or p_len%4<>0 then raise exception 'longueur invalide'; end if;
  while length(r)<p_len loop
    b:=uuid_send(gen_random_uuid());           -- source aléatoire cryptographique
    for i in 0..15 loop
      continue when i in (6,8);                -- octets contenant les bits fixes version/variante de l'UUID
      v:=get_byte(b,i);
      if v<248 then r:=r||substr(alpha,(v%31)+1,1); end if;  -- rejet des octets >= 248 : aucun biais
      exit when length(r)>=p_len;
    end loop;
  end loop;
  return 'CM-'||to_char(now(),'YYYY')||'-'||regexp_replace(r,'(.{4})(?=.)','\1-','g');
end $$;
revoke all on function generate_tracking_number(int) from public, anon, authenticated;

-- Génère le numéro à la création (réessaie en cas de collision ; l'index unique reste le garde-fou final)
create or replace function set_tracking_number() returns trigger language plpgsql security definer set search_path='' as $$
declare n text; tries int:=0;
begin
  if new.tracking_number is null or btrim(new.tracking_number)='' then
    loop
      n:=public.generate_tracking_number();
      exit when not exists(select 1 from public.shipments where upper(tracking_number)=n);
      tries:=tries+1; if tries>10 then raise exception 'Impossible de générer un numéro unique'; end if;
    end loop;
    new.tracking_number:=n;
  end if;
  return new;
end $$;
drop trigger if exists shipments_set_tn on shipments;
create trigger shipments_set_tn before insert on shipments for each row execute function set_tracking_number();

-- Le numéro est communiqué au client : il ne doit plus jamais changer
create or replace function forbid_tn_change() returns trigger language plpgsql set search_path='' as $$
begin
  if new.tracking_number is distinct from old.tracking_number then raise exception 'Le numéro de suivi est non modifiable'; end if;
  return new;
end $$;
drop trigger if exists shipments_tn_immutable on shipments;
create trigger shipments_tn_immutable before update on shipments for each row execute function forbid_tn_change();

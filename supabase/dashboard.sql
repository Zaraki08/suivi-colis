-- Statistiques du tableau de bord. À exécuter dans l'éditeur SQL (après schema.sql).
drop function if exists admin_stats();
create or replace function admin_stats(p_days int default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r jsonb; f timestamptz:=case when p_days is null then '-infinity'::timestamptz else now()-make_interval(days=>p_days) end;
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 select jsonb_build_object(
  'total',(select count(*) from public.shipments where deleted_at is null and created_at>=f),
  'active',(select count(*) from public.shipments where deleted_at is null and is_active and status not in ('Livré','Annulé')),
  'delivered',(select count(*) from public.shipments where deleted_at is null and created_at>=f and status='Livré'),
  'problems',(select count(*) from public.shipments where deleted_at is null and status in ('Retardé','Incident')),
  'events_7d',(select count(*) from public.tracking_events where occurred_at between now()-interval '7 days' and now()),
  'avg_days',(select round(avg(extract(epoch from (updated_at-created_at))/86400)::numeric,1) from public.shipments where deleted_at is null and created_at>=f and status='Livré'),
  'by_status',(select coalesce(jsonb_object_agg(status,n),'{}') from (select status,count(*) n from public.shipments where deleted_at is null and created_at>=f group by status) x),
  'by_mode',(select coalesce(jsonb_object_agg(transport_mode,n),'{}') from (select transport_mode,count(*) n from public.shipments where deleted_at is null and created_at>=f group by transport_mode) x),
  'by_month',(select coalesce(jsonb_agg(jsonb_build_object('m',to_char(m,'YYYY-MM'),'n',n) order by m),'[]') from (
      select g m,(select count(*) from public.shipments where deleted_at is null and date_trunc('month',created_at)=g) n
      from generate_series(date_trunc('month',now())-interval '5 months',date_trunc('month',now()),interval '1 month') g) x),
  'top_countries',(select coalesce(jsonb_agg(jsonb_build_object('name',name_fr,'n',n) order by n desc),'[]') from (
      select c.name_fr,count(*) n from public.shipments s join public.countries c on c.code=s.destination_country
      where s.deleted_at is null and s.created_at>=f group by c.name_fr order by n desc limit 5) x),
  'trash',(select count(*) from public.shipments where deleted_at is not null),
  'closed',(select count(*) from public.shipments where deleted_at is null and not is_active),
  'stale',(select count(*) from public.shipments where deleted_at is null and is_active and status not in ('Livré','Annulé') and updated_at < now()-interval '7 days'),
  'hidden_events',(select count(*) from public.tracking_events where not is_public),
  'watch',(select coalesce(jsonb_agg(jsonb_build_object('tn',tracking_number,'status',status,'at',updated_at) order by updated_at),'[]') from (
      select tracking_number,status,updated_at from public.shipments where deleted_at is null and status in ('Retardé','Incident','En attente d''informations') order by updated_at limit 6) x),
  'top_origins',(select coalesce(jsonb_agg(jsonb_build_object('name',name_fr,'n',n) order by n desc),'[]') from (
      select c.name_fr,count(*) n from public.shipments s join public.countries c on c.code=s.origin_country
      where s.deleted_at is null and s.created_at>=f group by c.name_fr order by n desc limit 5) x),
  'events_14d',(select coalesce(jsonb_agg(jsonb_build_object('d',to_char(g at time zone 'UTC','YYYY-MM-DD'),'n',n) order by g),'[]') from (
      select g,(select count(*) from public.tracking_events e where (e.occurred_at at time zone 'UTC')::date=(g at time zone 'UTC')::date) n
      from generate_series(now()-interval '13 days',now(),interval '1 day') g) x),
  'recent',(select coalesce(jsonb_agg(jsonb_build_object('action',action,'entity',entity_type,'at',created_at) order by created_at desc),'[]') from (
      select action,entity_type,created_at from public.audit_logs order by created_at desc limit 8) x)
 ) into r;
 return r;
end $$;
revoke all on function admin_stats(int) from public, anon;
grant execute on function admin_stats(int) to authenticated;

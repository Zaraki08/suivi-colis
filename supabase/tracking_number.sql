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

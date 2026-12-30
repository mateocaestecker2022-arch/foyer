-- Foyer : à coller dans Supabase > SQL Editor > Run.
-- Peut être relancé sans danger : ne touche à aucune table existante d'une autre appli.

create table if not exists public.foyers (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(nom) between 1 and 60),
  code_invitation text not null unique
    default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  cree_le timestamptz not null default now()
);

create table if not exists public.foyer_membres (
  user_id uuid primary key references auth.users(id) on delete cascade,
  foyer_id uuid not null references public.foyers(id) on delete cascade,
  prenom text not null check (length(prenom) between 1 and 40)
);
create index if not exists foyer_membres_foyer on public.foyer_membres(foyer_id);

-- Table à part : chacun ne voit que son propre jeton Siri.
create table if not exists public.foyer_jetons (
  user_id uuid primary key references public.foyer_membres(user_id) on delete cascade,
  jeton text not null unique default replace(gen_random_uuid()::text, '-', '')
);

create or replace function public.foyer_mien() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.foyer_id from public.foyer_membres m where m.user_id = auth.uid()
$$;

create table if not exists public.foyer_courses (
  id uuid primary key default gen_random_uuid(),
  foyer_id uuid not null default public.foyer_mien() references public.foyers(id) on delete cascade,
  nom text not null check (length(nom) between 1 and 120),
  fait boolean not null default false,
  ajoute_par uuid default auth.uid() references auth.users(id) on delete set null,
  cree_le timestamptz not null default now()
);
create index if not exists foyer_courses_foyer on public.foyer_courses(foyer_id);

create table if not exists public.foyer_evenements (
  id uuid primary key default gen_random_uuid(),
  foyer_id uuid not null default public.foyer_mien() references public.foyers(id) on delete cascade,
  titre text not null check (length(titre) between 1 and 120),
  jour date not null,
  heure time,
  note text not null default '' check (length(note) <= 500),
  repetition text not null default 'aucune' check (repetition in ('aucune','semaine','mois','annee')),
  cree_par uuid default auth.uid() references auth.users(id) on delete set null,
  cree_le timestamptz not null default now()
);
create index if not exists foyer_evenements_foyer on public.foyer_evenements(foyer_id);
-- Jours où l'événement est terminé : un événement répété se coche une fois par jour concerné.
alter table public.foyer_evenements add column if not exists faits date[] not null default '{}';

-- ── Droits ─────────────────────────────────────────────────────
alter table public.foyers enable row level security;
alter table public.foyer_membres enable row level security;
alter table public.foyer_jetons enable row level security;
alter table public.foyer_courses enable row level security;
alter table public.foyer_evenements enable row level security;

revoke all on public.foyers, public.foyer_membres, public.foyer_jetons,
  public.foyer_courses, public.foyer_evenements from anon, authenticated;
grant select on public.foyers, public.foyer_membres, public.foyer_jetons to authenticated;
grant select, insert, update, delete on public.foyer_courses, public.foyer_evenements to authenticated;

drop policy if exists foyer_lecture on public.foyers;
create policy foyer_lecture on public.foyers for select to authenticated
  using (id = (select public.foyer_mien()));
drop policy if exists membres_lecture on public.foyer_membres;
create policy membres_lecture on public.foyer_membres for select to authenticated
  using (foyer_id = (select public.foyer_mien()));
drop policy if exists jeton_lecture on public.foyer_jetons;
create policy jeton_lecture on public.foyer_jetons for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists courses_foyer on public.foyer_courses;
create policy courses_foyer on public.foyer_courses for all to authenticated
  using (foyer_id = (select public.foyer_mien())) with check (foyer_id = (select public.foyer_mien()));
drop policy if exists evenements_foyer on public.foyer_evenements;
create policy evenements_foyer on public.foyer_evenements for all to authenticated
  using (foyer_id = (select public.foyer_mien())) with check (foyer_id = (select public.foyer_mien()));

-- ── Créer, rejoindre, quitter un foyer ─────────────────────────
create or replace function public.foyer_creer(p_nom text, p_prenom text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if public.foyer_mien() is not null then raise exception 'Tu fais déjà partie d''un foyer'; end if;
  insert into public.foyers(nom) values (trim(p_nom)) returning id into v_id;
  insert into public.foyer_membres values (auth.uid(), v_id, trim(p_prenom));
  insert into public.foyer_jetons(user_id) values (auth.uid());
end $$;

create or replace function public.foyer_rejoindre(p_code text, p_prenom text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if public.foyer_mien() is not null then raise exception 'Tu fais déjà partie d''un foyer'; end if;
  select id into v_id from public.foyers where code_invitation = upper(trim(p_code));
  if v_id is null then raise exception 'Code d''invitation inconnu'; end if;
  insert into public.foyer_membres values (auth.uid(), v_id, trim(p_prenom));
  insert into public.foyer_jetons(user_id) values (auth.uid());
end $$;

create or replace function public.foyer_quitter() returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.foyer_mien();
begin
  delete from public.foyer_membres where user_id = auth.uid();
  delete from public.foyers f where f.id = v_id
    and not exists (select 1 from public.foyer_membres m where m.foyer_id = v_id);
end $$;

create or replace function public.foyer_nouveau_jeton() returns void
language sql security definer set search_path = '' as $$
  update public.foyer_jetons set jeton = replace(gen_random_uuid()::text, '-', '')
  where user_id = auth.uid()
$$;

-- ── Ajout d'articles : « du riz, des pâtes et du lait » → 3 lignes ──
create or replace function public.foyer_inserer(p_foyer uuid, p_user uuid, p_texte text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v text := left(translate(coalesce(p_texte, ''), '’', ''''), 500);
  v_nom text;
  v_noms text[] := '{}';
begin
  v := regexp_replace(v, '[.!?\s]+$', '');
  v := regexp_replace(v, '^\s*(ajoute[rsz]?|mets|rajoute[rsz]?)\s+', '', 'i');
  v := regexp_replace(v, '\s+(à|a|sur|dans)\s+(la|ma|notre)\s+liste(\s+(de|des)\s+courses?)?$', '', 'i');
  foreach v_nom in array regexp_split_to_array(v, '\s*,(?!\d)\s*|\s*\n\s*|\s+et\s+(?!demie?\y)') loop
    v_nom := regexp_replace(trim(v_nom), '^et\s+', '', 'i');
    v_nom := trim(regexp_replace(v_nom, '^(du|des|de la|de l''|de|d''|une?|le|la|les|l'')(\s+|(?<=''))', '', 'i'));
    continue when v_nom = '';
    v_nom := left(upper(left(v_nom, 1)) || substr(v_nom, 2), 120);
    v_noms := v_noms || v_nom;
    if not exists (select 1 from public.foyer_courses c
                   where c.foyer_id = p_foyer and not c.fait and lower(c.nom) = lower(v_nom)) then
      insert into public.foyer_courses(foyer_id, nom, ajoute_par) values (p_foyer, v_nom, p_user);
    end if;
    exit when cardinality(v_noms) >= 20;
  end loop;
  if cardinality(v_noms) = 0 then return 'Je n''ai pas compris l''article'; end if;
  return 'C''est dans la liste : ' || array_to_string(v_noms, ', ');
end $$;

create or replace function public.foyer_ajouter(p_texte text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if public.foyer_mien() is null then raise exception 'Aucun foyer'; end if;
  return public.foyer_inserer(public.foyer_mien(), auth.uid(), p_texte);
end $$;

-- Appelée par le Raccourci Siri, sans session : le jeton personnel fait foi
-- et ne permet que d'ajouter des articles, jamais de lire.
create or replace function public.foyer_vocal(jeton text, texte text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_foyer uuid;
begin
  select m.user_id, m.foyer_id into v_user, v_foyer
    from public.foyer_jetons j join public.foyer_membres m on m.user_id = j.user_id
   where j.jeton = trim(foyer_vocal.jeton);
  if v_user is null then return 'Le code Siri n''est plus valable. Reprends-le dans l''appli Foyer.'; end if;
  return public.foyer_inserer(v_foyer, v_user, texte);
end $$;

revoke execute on function public.foyer_mien(), public.foyer_creer(text,text), public.foyer_rejoindre(text,text),
  public.foyer_quitter(), public.foyer_nouveau_jeton(), public.foyer_inserer(uuid,uuid,text),
  public.foyer_ajouter(text), public.foyer_vocal(text,text) from public, anon, authenticated;
grant execute on function public.foyer_mien(), public.foyer_creer(text,text), public.foyer_rejoindre(text,text),
  public.foyer_quitter(), public.foyer_nouveau_jeton(), public.foyer_ajouter(text) to authenticated;
grant execute on function public.foyer_vocal(text,text) to anon, authenticated;

-- Cocher ou décocher un jour, sans écraser ce qu'un autre téléphone vient de cocher.
-- Droits de l'appelant : les règles de foyer_evenements s'appliquent.
create or replace function public.foyer_terminer(p_evenement uuid, p_jour date, p_fait boolean) returns void
language sql set search_path = '' as $$
  update public.foyer_evenements
     set faits = case when p_fait then array_append(array_remove(faits, p_jour), p_jour) else array_remove(faits, p_jour) end
   where id = p_evenement
$$;
revoke execute on function public.foyer_terminer(uuid,date,boolean) from public, anon, authenticated;
grant execute on function public.foyer_terminer(uuid,date,boolean) to authenticated;

-- ── Mise à jour en direct sur les autres téléphones ────────────
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then return; end if;
  foreach t in array array['foyer_courses','foyer_evenements','foyer_membres'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ── Rappels de l'agenda, la veille ─────────────────────────────
-- Un abonnement par téléphone. Envoi : rappels/envoyer.mjs, lancé par GitHub Actions.
create table if not exists public.foyer_abonnements (
  endpoint text primary key check (length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'),
  user_id uuid not null references public.foyer_membres(user_id) on delete cascade,
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  cree_le timestamptz not null default now()
);
create index if not exists foyer_abonnements_user on public.foyer_abonnements(user_id);

-- Ce qui est déjà parti, pour ne jamais prévenir deux fois.
create table if not exists public.foyer_rappels (
  endpoint text not null references public.foyer_abonnements(endpoint) on delete cascade,
  evenement uuid not null references public.foyer_evenements(id) on delete cascade,
  jour date not null,
  primary key (endpoint, evenement, jour)
);
create index if not exists foyer_rappels_evenement on public.foyer_rappels(evenement);

-- Empreinte SHA-256 du secret de l'expéditeur. Le secret lui-même n'est que dans GitHub.
create table if not exists public.foyer_secret (empreinte bytea primary key);

alter table public.foyer_abonnements enable row level security;
alter table public.foyer_rappels enable row level security;
alter table public.foyer_secret enable row level security;
revoke all on public.foyer_abonnements, public.foyer_rappels, public.foyer_secret from anon, authenticated;

create or replace function public.foyer_abonner(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.foyer_mien() is null then raise exception 'Aucun foyer'; end if;
  insert into public.foyer_abonnements(endpoint, user_id, p256dh, auth)
    values (p_endpoint, auth.uid(), p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

create or replace function public.foyer_desabonner(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.foyer_abonnements where endpoint = p_endpoint and user_id = auth.uid()
$$;

-- Même règle que tombe() dans app.js : le 31 tombe le 30 en avril.
create or replace function public.foyer_tombe(p_debut date, p_repetition text, p_jour date) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when p_jour < p_debut then false
    when p_jour = p_debut then true
    when p_repetition = 'semaine' then (p_jour - p_debut) % 7 = 0
    when p_repetition in ('mois', 'annee') then
      extract(day from p_jour) = least(extract(day from p_debut),
        extract(day from date_trunc('month', p_jour::timestamp) + interval '1 month - 1 day'))
      and (p_repetition = 'mois' or extract(month from p_jour) = extract(month from p_debut))
    else false end
$$;

create or replace function public.foyer_rappels_a_envoyer(p_secret text)
returns table (endpoint text, p256dh text, auth text, evenement uuid, titre text, jour date, heure time)
language plpgsql security definer set search_path = '' as $$
declare v_jour date := (now() at time zone 'Europe/Paris')::date + 1;
begin
  if not exists (select 1 from public.foyer_secret s where s.empreinte = sha256(convert_to(p_secret, 'UTF8')))
    then raise exception 'Accès refusé'; end if;
  return query
    select a.endpoint, a.p256dh, a.auth, e.id, e.titre, v_jour, e.heure
      from public.foyer_abonnements a
      join public.foyer_membres m on m.user_id = a.user_id
      join public.foyer_evenements e on e.foyer_id = m.foyer_id
     where public.foyer_tombe(e.jour, e.repetition, v_jour)
       and not (v_jour = any(e.faits))
       and not exists (select 1 from public.foyer_rappels r
                       where r.endpoint = a.endpoint and r.evenement = e.id and r.jour = v_jour)
     order by a.endpoint, e.heure nulls first, e.titre;
end $$;

-- p_envoyes : [{endpoint, evenement, jour}] ; p_morts : téléphones qui n'existent plus.
create or replace function public.foyer_rappels_bilan(p_secret text, p_envoyes jsonb, p_morts text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.foyer_secret s where s.empreinte = sha256(convert_to(p_secret, 'UTF8')))
    then raise exception 'Accès refusé'; end if;
  insert into public.foyer_rappels(endpoint, evenement, jour)
    select x.endpoint, x.evenement, x.jour
      from jsonb_to_recordset(p_envoyes) as x(endpoint text, evenement uuid, jour date)
      join public.foyer_abonnements a on a.endpoint = x.endpoint
      join public.foyer_evenements e on e.id = x.evenement
    on conflict do nothing;
  delete from public.foyer_abonnements a where a.endpoint = any(p_morts);
  delete from public.foyer_rappels r where r.jour < current_date - 7;
end $$;

-- Bouton « Terminé » d'une notification, sans session : l'adresse secrète du téléphone fait foi
-- et ne permet que de terminer des événements de son foyer, jamais de lire.
create or replace function public.foyer_terminer_rappel(p_endpoint text, p_auth text, p_evenements uuid[], p_jour date) returns void
language plpgsql security definer set search_path = '' as $$
declare v_foyer uuid;
begin
  select m.foyer_id into v_foyer
    from public.foyer_abonnements a join public.foyer_membres m on m.user_id = a.user_id
   where a.endpoint = p_endpoint and a.auth = p_auth;
  if v_foyer is null then raise exception 'Accès refusé'; end if;
  update public.foyer_evenements e set faits = array_append(e.faits, p_jour)
   where e.id = any(p_evenements) and e.foyer_id = v_foyer
     and public.foyer_tombe(e.jour, e.repetition, p_jour) and not (p_jour = any(e.faits));
end $$;

revoke execute on function public.foyer_terminer_rappel(text,text,uuid[],date) from public, anon, authenticated;
grant execute on function public.foyer_terminer_rappel(text,text,uuid[],date) to anon;
revoke execute on function public.foyer_abonner(text,text,text), public.foyer_desabonner(text),
  public.foyer_tombe(date,text,date), public.foyer_rappels_a_envoyer(text),
  public.foyer_rappels_bilan(text,jsonb,text[]) from public, anon, authenticated;
grant execute on function public.foyer_abonner(text,text,text), public.foyer_desabonner(text) to authenticated;
grant execute on function public.foyer_rappels_a_envoyer(text), public.foyer_rappels_bilan(text,jsonb,text[]) to anon;

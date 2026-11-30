-- Suivi des clics maison : quelle action, sur quelle page, quand. Jamais d'adresse complète, de nom,
-- de note ni de contenu. Chaque compte n'écrit et ne lit que ses lignes ; l'appli efface celles de
-- plus de 180 jours. Aucune donnée existante n'est modifiée.

create table public.ui_event (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  action text not null check (action ~ '^[a-z0-9-]{1,64}$'),
  page text not null check (page ~ '^[a-z_]{1,32}(:[a-z_]{1,31})?$'),
  at timestamptz not null default now()
);

create index ui_event_user_at_idx on public.ui_event (user_id, at desc);

alter table public.ui_event enable row level security;

create policy ui_event_insert_own on public.ui_event
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy ui_event_select_own on public.ui_event
  for select to authenticated using (user_id = (select auth.uid()));
-- Seulement pour la purge : une ligne récente ne s'efface pas.
create policy ui_event_purge_own on public.ui_event
  for delete to authenticated
  using (user_id = (select auth.uid()) and at < now() - interval '180 days');

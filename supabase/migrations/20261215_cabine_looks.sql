-- v7 : looks prêts de la cabine (déjà appliqué sur le projet boutique-sora)
create table public.cabine_looks (
  id bigint generated always as identity primary key,
  titre text not null,
  description text,
  look_id bigint references public.looks(id) on delete set null,
  image_url text not null,
  product_ids bigint[] not null default '{}',
  couleurs jsonb not null default '{}',   -- couleur à mettre au sac, ex. {"17":"Beige"}
  tags text not null default '',          -- mots-clés pour « Décris ton style »
  position int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.cabine_looks enable row level security;
create policy "cabine_looks: lecture" on public.cabine_looks for select to authenticated using (active or public.is_admin());
create policy "cabine_looks: admin" on public.cabine_looks for all to authenticated using (public.is_admin()) with check (public.is_admin());

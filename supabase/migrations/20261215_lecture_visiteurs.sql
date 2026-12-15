-- Fiches produit visibles sans compte (lien partagé sur WhatsApp, etc.)
-- Les visiteurs (rôle « anon ») peuvent seulement LIRE le catalogue actif.
-- Favoris, sac, commandes, profils et tout le reste restent réservés aux comptes connectés.
-- À appliquer dans Supabase > SQL Editor, après validation.

grant select on public.products, public.product_variants, public.product_images,
                public.reviews, public.looks, public.look_items to anon;

create policy "produits: lecture visiteurs" on public.products
  for select to anon using (active);

create policy "variantes: lecture visiteurs" on public.product_variants
  for select to anon using (exists (select 1 from public.products p where p.id = product_id and p.active));

create policy "photos produit: lecture visiteurs" on public.product_images
  for select to anon using (exists (select 1 from public.products p where p.id = product_id and p.active));

create policy "avis: lecture visiteurs" on public.reviews
  for select to anon using (true);

create policy "looks: lecture visiteurs" on public.looks
  for select to anon using (active);

create policy "look_items: lecture visiteurs" on public.look_items
  for select to anon using (true);

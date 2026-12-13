-- Schéma de la boutique SORA (déjà appliqué sur le projet Supabase « boutique-sora »).
-- Gardé ici comme référence et pour recréer la base si besoin.

-- PROFILS ------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text, phone text, address text,
  role text not null default 'client' check (role in ('client','admin')),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;

-- Crée le profil à l'inscription ; ce compte-là devient admin automatiquement
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone, role)
  values (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone',
    case when lower(new.email) = 'bamousalifcamara@gmail.com' then 'admin' else 'client' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- CATALOGUE ----------------------------------------------------------------
create table public.products (
  id bigint generated always as identity primary key,
  name text not null,
  category text not null check (category in ('Haut','Bas','Chaussures','Accessoire')),
  price integer not null check (price >= 0),
  image_url text,
  sizes text[] not null default '{}',
  stock integer not null default 0 check (stock >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.looks (
  id bigint generated always as identity primary key,
  name text not null, image_url text not null,
  position integer not null default 0, active boolean not null default true
);
create table public.look_items (
  look_id bigint not null references public.looks(id) on delete cascade,
  product_id bigint not null references public.products(id) on delete cascade,
  pin_x numeric not null default 50, pin_y numeric not null default 50,
  position integer not null default 0,
  primary key (look_id, product_id)
);

-- FAVORIS ------------------------------------------------------------------
create table public.favorites (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  product_id bigint not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

-- COMMANDES ----------------------------------------------------------------
create table public.orders (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'en_attente'
    check (status in ('en_attente','confirmee','en_livraison','livree','annulee')),
  total integer not null default 0,
  customer_name text not null, phone text not null, address text not null, payment text not null,
  created_at timestamptz not null default now()
);
create table public.order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders(id) on delete cascade,
  product_id bigint references public.products(id) on delete set null,
  name text not null, size text, qty integer not null check (qty > 0), unit_price integer not null
);

-- SÉCURITÉ (RLS) -------------------------------------------------------------
-- Clients : lisent le catalogue, gèrent leurs favoris, voient leurs commandes,
--           modifient nom/téléphone/adresse (jamais leur rôle).
-- Admin   : gère produits, looks, photos et statut des commandes.
-- Voir les politiques détaillées dans le tableau de bord Supabase > Authentication > Policies.

-- PASSER COMMANDE ------------------------------------------------------------
-- public.place_order(p_items jsonb, p_name, p_phone, p_address, p_payment)
-- vérifie la connexion, les tailles, le stock, recalcule les prix côté serveur,
-- crée la commande + ses lignes et décrémente le stock, en une seule transaction.

-- PHOTOS ---------------------------------------------------------------------
-- Bucket public « produits » : lecture pour tous, envoi/modification réservés à l'admin.
-- Temps réel activé sur public.orders (notification « nouvelle commande » côté admin).

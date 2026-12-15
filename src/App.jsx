import { lazy, Suspense } from 'react'
import { HashRouter, Routes, Route, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ShopProvider, useShop } from './context/ShopContext'
import { CONFIG } from './lib/config'
import CartDrawer from './components/CartDrawer'
import Login from './pages/Login'
import Looks from './pages/Looks'
import Home from './pages/Home'
import Shop from './pages/Shop'
import Favorites from './pages/Favorites'
import Account from './pages/Account'
const Admin = lazy(() => import('./pages/Admin'))
const Product = lazy(() => import('./pages/Product'))
const Cabine = lazy(() => import('./pages/Cabine'))

// Bloque l'accès au site tant qu'on n'est pas connecté
function Protected({ admin = false }) {
  const { user, isAdmin, loading, profile } = useAuth()
  const loc = useLocation()
  if (loading) return <div className="center-load">Chargement…</div>
  if (!user) return <Navigate to="/connexion" replace state={{ from: loc.pathname }} />
  if (admin && profile && !isAdmin) return <Navigate to="/" replace />
  if (admin && !profile) return <div className="center-load">Chargement…</div>
  return <Outlet />
}

// Fiche produit ouverte depuis un lien partagé : visible sans compte
function Public() {
  const { loading } = useAuth()
  if (loading) return <div className="center-load">Chargement…</div>
  return <Outlet />
}

// Petites icônes du menu du bas (téléphone)
const ICONS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  shop: 'M5 8h14l-1 13H6L5 8z M9 8V6a3 3 0 0 1 6 0v2',
  looks: 'M12 3a2.5 2.5 0 1 1 0 5a2.5 2.5 0 0 1 0-5z M8 21v-6l-2-1 2-5h8l2 5-2 1v6',
  cabine: 'M4 4h16v16H4z M12 4v16 M9 12h1 M14 12h1',
  fav: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  user: 'M12 4a4 4 0 1 1 0 8a4 4 0 0 1 0-8z M4 21c1-4 4-6 8-6s7 2 8 6',
}
const Icon = ({ d }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={d} /></svg>

function Footer() {
  return (
    <footer className="foot">
      <div className="foot-in">
        <div>
          <div className="logo">{CONFIG.brand}<small>{CONFIG.sub}</small></div>
          <p className="mute small">Streetwear à Bamako. Livraison selon ton quartier, paiement à la livraison, Orange Money ou Moov Money.</p>
        </div>
        <nav className="foot-links">
          <NavLink to="/boutique">Boutique</NavLink>
          <NavLink to="/looks">Looks</NavLink>
          <NavLink to="/cabine">Cabine</NavLink>
          <NavLink to="/compte">Mon compte</NavLink>
        </nav>
        <a className="btn wa foot-wa" href={`https://wa.me/${CONFIG.whatsapp}`} target="_blank" rel="noopener noreferrer">Une question ? Écris-nous sur WhatsApp</a>
      </div>
      <p className="tiny">© {new Date().getFullYear()} {CONFIG.brand} {CONFIG.sub}</p>
    </footer>
  )
}

function Layout() {
  const { user, isAdmin, profile, signOut } = useAuth()
  const { count, setCartOpen } = useShop()
  const loc = useLocation()
  const tabs = [['/', 'Accueil', 'home'], ['/boutique', 'Boutique', 'shop'], ['/looks', 'Looks', 'looks'], ['/cabine', 'Cabine', 'cabine'], ['/favoris', 'Favoris', 'fav']]
  return (
    <div className="shell">
      <header className="top">
        <NavLink to="/" className="logo">{CONFIG.brand}<small>{CONFIG.sub}</small></NavLink>
        <nav className="mainnav">
          <NavLink to="/" end>Accueil</NavLink>
          <NavLink to="/looks">Looks</NavLink>
          <NavLink to="/boutique">Boutique</NavLink>
          <NavLink to="/cabine">Cabine</NavLink>
          <NavLink to="/favoris">Favoris</NavLink>
        </nav>
        <div className="topright">
          {user ? <>
            <NavLink to="/compte" className="acclink" aria-label="Mon compte"><Icon d={ICONS.user} /><span>{profile?.full_name?.split(' ')[0] || 'Mon compte'}</span></NavLink>
            {isAdmin && <NavLink to="/admin" className="adminlink">Admin</NavLink>}
            <button className="bagbtn" onClick={() => setCartOpen(true)} aria-label="Ouvrir le sac">
              <Icon d={ICONS.shop} />
              <span>{count}</span>
            </button>
            <button className="ghost small out" onClick={signOut}>Déconnexion</button>
          </> : <NavLink to="/connexion" state={{ from: loc.pathname }} className="btn navlogin">Se connecter</NavLink>}
        </div>
      </header>
      <Suspense fallback={<div className="center-load">Chargement…</div>}><Outlet /></Suspense>
      <Footer />
      <nav className="tabbar" aria-label="Menu principal">
        {tabs.map(([to, label, ic]) => (
          <NavLink key={to} to={to} end={to === '/'}><Icon d={ICONS[ic]} /><span>{label}</span></NavLink>
        ))}
      </nav>
      {user && <CartDrawer />}
    </div>
  )
}

export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <ShopProvider>
          <Routes>
            <Route path="/connexion" element={<Login />} />
            <Route element={<Public />}>
              <Route element={<Layout />}>
                <Route path="/produit/:id" element={<Product />} />
              </Route>
            </Route>
            <Route element={<Protected />}>
              <Route element={<Layout />}>
                <Route path="/" element={<Home />} />
                <Route path="/looks" element={<Looks />} />
                <Route path="/boutique" element={<Shop />} />
                <Route path="/favoris" element={<Favorites />} />
                <Route path="/cabine" element={<Cabine />} />
                <Route path="/compte" element={<Account />} />
                <Route element={<Protected admin />}>
                  <Route path="/admin" element={<Admin />} />
                </Route>
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ShopProvider>
      </AuthProvider>
    </HashRouter>
  )
}

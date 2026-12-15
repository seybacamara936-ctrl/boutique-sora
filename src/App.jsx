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

function Layout() {
  const { user, isAdmin, profile, signOut } = useAuth()
  const { count, setCartOpen } = useShop()
  const loc = useLocation()
  return (
    <div className="shell">
      <header className="top">
        <NavLink to="/" className="logo">{CONFIG.brand}<small>{CONFIG.sub}</small></NavLink>
        <nav>
          <NavLink to="/" end>Accueil</NavLink>
          <NavLink to="/looks">Looks</NavLink>
          <NavLink to="/boutique">Boutique</NavLink>
          <NavLink to="/cabine">Cabine IA</NavLink>
          <NavLink to="/favoris">Favoris</NavLink>
          {user ? <>
            <NavLink to="/compte">{profile?.full_name?.split(' ')[0] || 'Mon compte'}</NavLink>
            {isAdmin && <NavLink to="/admin" className="adminlink">Admin</NavLink>}
            <button className="bagbtn" onClick={() => setCartOpen(true)} aria-label="Ouvrir le sac">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M5 8h14l-1 13H6L5 8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>
              <span>{count}</span>
            </button>
            <button className="ghost small out" onClick={signOut}>Déconnexion</button>
          </> : <NavLink to="/connexion" state={{ from: loc.pathname }} className="btn navlogin">Se connecter</NavLink>}
        </nav>
      </header>
      <Suspense fallback={<div className="center-load">Chargement…</div>}><Outlet /></Suspense>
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

import { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { supabase, errMsg, img } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { CONFIG } from '../lib/config'

export default function Login() {
  const { user, loading } = useAuth()
  const loc = useLocation()
  const [mode, setMode] = useState('login') // login | signup | reset
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState({ type: '', text: '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  if (!loading && user) return <Navigate to={loc.state?.from || '/'} replace />

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setMsg({})
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: f.email.trim(), password: f.password })
        if (error) throw error
      } else if (mode === 'signup') {
        if (!f.name.trim()) throw new Error('Indique ton nom.')
        const { data, error } = await supabase.auth.signUp({
          email: f.email.trim(),
          password: f.password,
          options: { data: { full_name: f.name.trim(), phone: f.phone.trim() }, emailRedirectTo: location.href.split('#')[0] },
        })
        if (error) throw error
        if (!data.session) setMsg({ type: 'ok', text: 'Compte créé ! Ouvre l’e-mail de confirmation, puis reviens te connecter.' })
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(f.email.trim(), { redirectTo: location.href.split('#')[0] })
        if (error) throw error
        setMsg({ type: 'ok', text: 'Si ce compte existe, un lien de réinitialisation vient d’être envoyé.' })
      }
    } catch (err) {
      setMsg({ type: 'err', text: errMsg(err) })
    }
    setBusy(false)
  }

  return (
    <div className="login">
      <div className="login-art">
        <div className="login-figs">
          {[2, 1, 3].map((i) => <img key={i} src={img(`images/m${i}.png`)} alt="" />)}
        </div>
        <div className="login-brand">{CONFIG.brand}<small>{CONFIG.sub}</small></div>
      </div>
      <form className="login-box" onSubmit={submit}>
        <h1>{mode === 'login' ? 'Connexion' : mode === 'signup' ? 'Créer un compte' : 'Mot de passe oublié'}</h1>
        <p className="mute">
          {mode === 'login' ? 'Connecte-toi pour essayer les looks et commander.' : mode === 'signup' ? 'Inscris-toi en 30 secondes.' : 'On t’envoie un lien par e-mail.'}
        </p>
        {mode === 'signup' && (
          <>
            <label>Nom complet<input value={f.name} onChange={set('name')} autoComplete="name" required /></label>
            <label>Téléphone (WhatsApp)<input value={f.phone} onChange={set('phone')} type="tel" placeholder="+223 …" autoComplete="tel" /></label>
          </>
        )}
        <label>E-mail<input value={f.email} onChange={set('email')} type="email" autoComplete="email" required /></label>
        {mode !== 'reset' && (
          <label>Mot de passe<input value={f.password} onChange={set('password')} type="password" minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required /></label>
        )}
        {msg.text && <div className={'alert ' + msg.type}>{msg.text}</div>}
        <button className="btn" disabled={busy}>
          {busy ? 'Patiente…' : mode === 'login' ? 'Se connecter' : mode === 'signup' ? 'Créer mon compte' : 'Envoyer le lien'}
        </button>
        <div className="login-links">
          {mode !== 'login' && <button type="button" className="link" onClick={() => { setMode('login'); setMsg({}) }}>J’ai déjà un compte</button>}
          {mode !== 'signup' && <button type="button" className="link" onClick={() => { setMode('signup'); setMsg({}) }}>Créer un compte</button>}
          {mode === 'login' && <button type="button" className="link" onClick={() => { setMode('reset'); setMsg({}) }}>Mot de passe oublié ?</button>}
        </div>
      </form>
    </div>
  )
}

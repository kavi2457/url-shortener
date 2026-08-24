import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'
import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL

function App() {
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [authMode, setAuthMode] = useState('login')

  const [longUrl, setLongUrl] = useState('')
  const [result, setResult] = useState(null)
  const [shortenError, setShortenError] = useState('')
  const [shortenLoading, setShortenLoading] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setAuthLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  async function handleAuth(e) {
    e.preventDefault()
    setAuthError('')

    const { error } =
      authMode === 'login'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password })

    if (error) setAuthError(error.message)
  }

  async function handleLogout() {
    await supabase.auth.signOut()
  }

  async function handleShorten(e) {
    e.preventDefault()
    setShortenError('')
    setResult(null)
    setShortenLoading(true)

    try {
      const res = await axios.post(`${API_URL}/api/shorten`, { longUrl })
      setResult(res.data)
      setLongUrl('')
    } catch (err) {
      setShortenError(err.response?.data?.error || 'Something went wrong')
    } finally {
      setShortenLoading(false)
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-900 text-white">
        Loading...
      </div>
    )
  }

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-900">
        <form
          onSubmit={handleAuth}
          className="bg-gray-800 p-8 rounded-lg w-full max-w-sm space-y-4"
        >
          <h1 className="text-2xl font-bold text-white mb-4">
            {authMode === 'login' ? 'Log in' : 'Sign up'}
          </h1>

          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full p-2 rounded bg-gray-700 text-white outline-none"
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            className="w-full p-2 rounded bg-gray-700 text-white outline-none"
          />

          {authError && <p className="text-red-400 text-sm">{authError}</p>}

          <button
            type="submit"
            className="w-full bg-blue-600 hover:bg-blue-700 text-white p-2 rounded"
          >
            {authMode === 'login' ? 'Log in' : 'Sign up'}
          </button>

          <p className="text-gray-400 text-sm text-center">
            {authMode === 'login' ? "Don't have an account?" : 'Already have an account?'}{' '}
            <button
              type="button"
              onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}
              className="text-blue-400 underline"
            >
              {authMode === 'login' ? 'Sign up' : 'Log in'}
            </button>
          </p>
        </form>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8">
      <div className="max-w-xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-2xl font-bold">URL Shortener</h1>
          <button
            onClick={handleLogout}
            className="text-sm text-gray-400 hover:text-white underline"
          >
            Log out ({session.user.email})
          </button>
        </div>

        <form onSubmit={handleShorten} className="bg-gray-800 p-6 rounded-lg space-y-4">
          <input
            type="url"
            placeholder="Paste your long URL here"
            value={longUrl}
            onChange={(e) => setLongUrl(e.target.value)}
            required
            className="w-full p-3 rounded bg-gray-700 text-white outline-none"
          />
          <button
            type="submit"
            disabled={shortenLoading}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white p-3 rounded font-medium"
          >
            {shortenLoading ? 'Shortening...' : 'Shorten URL'}
          </button>
        </form>

        {shortenError && (
          <p className="text-red-400 mt-4 text-center">{shortenError}</p>
        )}

        {result && (
          <div className="bg-gray-800 p-6 rounded-lg mt-4 space-y-2">
            <p className="text-gray-400 text-sm">Your short link:</p>
            
              <a href={result.shortUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-400 text-lg break-all underline"
            >
              {result.shortUrl}
            </a>
          </div>
        )}
      </div>
    </div>
  )
}

export default App
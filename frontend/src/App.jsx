import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import LoginView from './components/LoginView';
import Dashboard from './components/Dashboard';

const SESSION_KEY = 'pulse_session';
const SESSION_DURATION = 12 * 60 * 60 * 1000; // 12 hours in milliseconds

const createSession = (userData) => {
  const sessionData = {
    user: userData,
    expiry: Date.now() + SESSION_DURATION
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(sessionData));
  return userData;
};

const validateSession = () => {
  try {
    const stored = localStorage.getItem(SESSION_KEY);
    if (!stored) return null;

    const sessionData = JSON.parse(stored);
    if (Date.now() > sessionData.expiry) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }

    return sessionData.user;
  } catch (error) {
    console.error('Session validation error:', error);
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
};

const clearSession = () => {
  localStorage.removeItem(SESSION_KEY);
};

export default function App() {
  const [authUser, setAuthUser] = useState(null);
  const [theme, setTheme] = useState('dark');
  const [isInitializing, setIsInitializing] = useState(true);
  const [location, setLocation] = useState(`${window.location.pathname}${window.location.search}`);

  useEffect(() => {
    // Validate and restore session on mount
    const restoredUser = validateSession();
    if (restoredUser) {
      setAuthUser(restoredUser);
    }
    setIsInitializing(false);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    const handleLocationChange = () => {
      setLocation(`${window.location.pathname}${window.location.search}`);
    };

    window.addEventListener('popstate', handleLocationChange);
    return () => window.removeEventListener('popstate', handleLocationChange);
  }, []);

  const navigate = (path) => {
    if (`${window.location.pathname}${window.location.search}` !== path) {
      window.history.pushState({}, '', path);
      setLocation(path);
    }
  };

  const openAuthPage = (tab = 'login') => {
    navigate(tab === 'register' ? '/auth?tab=register' : '/auth');
  };

  const closeAuthPage = () => {
    navigate('/');
  };

  const toggleTheme = () => {
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  };

  const handleAuthenticated = (userData) => {
    const sessionUser = createSession(userData);
    setAuthUser(sessionUser);
    navigate('/');
  };

  const handleLogout = () => {
    clearSession();
    setAuthUser(null);
  };

  if (isInitializing) {
    return (
      <main className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-300 dark:bg-[radial-gradient(circle_at_top_left,rgba(6,182,212,0.18),transparent_35%),radial-gradient(circle_at_top_right,rgba(14,165,233,0.12),transparent_30%),linear-gradient(180deg,#020617_0%,#0f172a_100%)] dark:text-slate-100 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-slate-300 dark:border-slate-700 border-t-cyan-500 mx-auto mb-4"></div>
          <p className="text-slate-600 dark:text-slate-400">Loading your session...</p>
        </div>
      </main>
    );
  }

  const authTab = new URLSearchParams(window.location.search).get('tab') === 'register' ? 'register' : 'login';
  const isAuthRoute = location === '/auth' || location === '/auth?tab=register' || location === '/login';

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-300 dark:bg-[radial-gradient(circle_at_top_left,rgba(6,182,212,0.18),transparent_35%),radial-gradient(circle_at_top_right,rgba(14,165,233,0.12),transparent_30%),linear-gradient(180deg,#020617_0%,#0f172a_100%)] dark:text-slate-100">
      <button
        onClick={toggleTheme}
        className="fixed top-6 right-6 z-50 p-2.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md hover:scale-105 transition-all duration-200"
        aria-label="Toggle theme"
      >
        {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
      </button>
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <header className="rounded-[2rem] border border-slate-200 bg-white/90 px-6 py-5 shadow-[0_20px_70px_rgba(15,23,42,0.08)] backdrop-blur transition-colors duration-300 dark:border-white/10 dark:bg-slate-950/70 dark:shadow-[0_30px_100px_rgba(2,6,23,0.45)]">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div>
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-white">The Pulse — Iligan City Digital Twin Operations Map</h1>
              <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
                Neo4j-backed municipal digital twin with QR access, live graph filtering, and secure asset maintenance.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 self-start">
              {authUser ? (
                <div className="flex items-center gap-3 rounded-2xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-900 transition-colors duration-300 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-50">
                  <div>
                    <div className="font-semibold">{authUser.name}</div>
                    <div className="text-cyan-700 dark:text-cyan-100/80">{authUser.role}</div>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="rounded-xl border border-cyan-300/30 bg-white px-3 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-cyan-800 transition hover:bg-cyan-100 dark:bg-slate-950/60 dark:text-cyan-50 dark:hover:bg-cyan-400/20"
                  >
                    Logout
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 transition-colors duration-300 dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-200">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">Municipal Operations Portal</div>
                    <div className="text-slate-500 dark:text-slate-400">Read-only access is active</div>
                  </div>
                  <button
                    onClick={() => openAuthPage('login')}
                    className="rounded-xl border border-cyan-300/30 bg-cyan-500 px-3 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-950 transition hover:bg-cyan-400"
                  >
                    Sign In
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {isAuthRoute ? (
          <div className="mx-auto w-full max-w-5xl">
            <LoginView
              initialTab={authTab}
              onAuthenticated={handleAuthenticated}
              onClose={closeAuthPage}
            />
          </div>
        ) : (
          <Dashboard
            authUser={authUser}
            onLogout={handleLogout}
            theme={theme}
            onRequestSignIn={openAuthPage}
          />
        )}
      </div>
    </main>
  );
}

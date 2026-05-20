import React, { useEffect, useRef, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { endpoints, fetchJson } from '../lib/api';
import RegisterEngineer from './RegisterEngineer';

const scannerContainerId = 'pulse-qr-scanner';

export default function LoginView({ onAuthenticated, initialTab = 'login', onClose }) {
  const [credentials, setCredentials] = useState({ identifier: '', password: '' });
  const [statusMessage, setStatusMessage] = useState('Ready for badge scan or credential sign-in.');
  const [error, setError] = useState('');
  const [currentTab, setCurrentTab] = useState(initialTab); // 'login' or 'register'
  const scannerRef = useRef(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    setCurrentTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    // Only initialize scanner when login tab is active
    if (currentTab !== 'login') {
      // Clean up scanner if switching away from login tab
      if (scannerRef.current) {
        scannerRef.current.clear().catch(() => {});
        scannerRef.current = null;
      }
      const container = document.getElementById(scannerContainerId);
      if (container) {
        container.innerHTML = '';
      }
      return undefined;
    }

    if (scannerRef.current) {
      return undefined;
    }

    const container = document.getElementById(scannerContainerId);
    if (container) {
      container.innerHTML = '';
    }

    const scanner = new Html5QrcodeScanner(
      scannerContainerId,
      {
        fps: 10,
        qrbox: { width: 240, height: 240 },
        aspectRatio: 1
      },
      false
    );

    scannerRef.current = scanner;

    const handleSuccess = async (decodedText) => {
      if (submitLockRef.current) {
        return;
      }

      submitLockRef.current = true;
      setStatusMessage('QR detected. Verifying worker identity...');
      setError('');

      try {
        const data = await fetchJson(endpoints.authQrLogin, {
          method: 'POST',
          body: JSON.stringify({ qrId: decodedText.trim() })
        });

        onAuthenticated({
          ...data,
          authMethod: 'qr',
          qrId: decodedText.trim()
        });
      } catch (authError) {
        submitLockRef.current = false;
        setError(authError.message === 'QR ID not recognized'
          ? 'That QR code was not found in Neo4j. Reseed the database and scan QR_ADMIN_2026 or QR_ENG_2026.'
          : authError.message);
        setStatusMessage('QR scan could not be completed. Try again or use your account credentials.');
      }
    };

    const handleDecodeFallback = () => {
      // Keep the scanner active; transient decode failures are expected.
    };

      scanner.render(handleSuccess, handleDecodeFallback);

    return () => {
      scanner.clear().catch(() => {});
      scannerRef.current = null;
      submitLockRef.current = false;
      const cleanupContainer = document.getElementById(scannerContainerId);
      if (cleanupContainer) {
        cleanupContainer.innerHTML = '';
      }
    };
  }, [onAuthenticated, currentTab]);

  const handleCredentialSubmit = (event) => {
    event.preventDefault();
    const identifier = credentials.identifier.trim();
    const password = credentials.password.trim();

    if (!identifier || !password) {
      setError('Enter your email or employee ID and password, or scan a valid worker QR token.');
      return;
    }

    fetchJson(endpoints.authPasswordLogin, {
      method: 'POST',
      body: JSON.stringify({ identifier, password })
    })
      .then((data) => {
        setError('');
        setStatusMessage('Credential login accepted.');
        onAuthenticated({
          ...data,
          authMethod: 'password',
          identifier
        });
      })
      .catch((authError) => {
        setError(authError.message === 'Credentials not recognized'
          ? 'No matching account was found. Check your email or employee ID and password.'
          : authError.message);
        setStatusMessage('Credential login could not be completed. Try again.');
      });
  };

  return (
    <div className="space-y-4">


      <div className="flex gap-2 justify-center md:justify-start items-center">
        <button
          onClick={() => {
            setCurrentTab('login');
            setError('');
            submitLockRef.current = false;
          }}
          className={`px-6 py-2 rounded-lg font-semibold transition-colors duration-300 ${
            currentTab === 'login'
              ? 'bg-cyan-500 text-white'
              : 'border border-slate-200 text-slate-700 dark:border-white/10 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
          }`}
        >
          Sign In
        </button>
        <button
          onClick={() => {
            setCurrentTab('register');
            setError('');
          }}
          className={`px-6 py-2 rounded-lg font-semibold transition-colors duration-300 ${
            currentTab === 'register'
              ? 'bg-blue-500 text-white'
              : 'border border-slate-200 text-slate-700 dark:border-white/10 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
          }`}
        >
          Register
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-white/10 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-800 ml-auto"
          >
            Close
          </button>
        )}
      </div>

      {currentTab === 'login' ? (
        <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-[2rem] border border-slate-200 bg-white p-8 text-slate-900 shadow-xl transition-colors duration-300 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-100 dark:shadow-[0_30px_120px_rgba(2,6,23,0.6)] backdrop-blur">
            <div className="max-w-xl space-y-5">
              <span className="inline-flex items-center rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-800 transition-colors duration-300 dark:border-cyan-400/30 dark:bg-cyan-400/10 dark:text-cyan-200">
                Municipal Operations Gateway
              </span>
              <h2 className="text-3xl font-semibold text-slate-900 sm:text-4xl dark:text-white">
                Iligan City Infrastructure Digital Twin & Operations Portal
              </h2>
              <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                Log in as an authorized administrator or utility engineer to manage multi-sector asset interdependencies, audit grid connections, adjust road network passability, and export system graph snapshots.
              </p>

              <form onSubmit={handleCredentialSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 transition-colors duration-300 dark:border-white/10 dark:bg-slate-900/60">
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Username</label>
                  <input
                    value={credentials.identifier}
                    onChange={(event) => setCredentials((current) => ({ ...current, identifier: event.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-slate-900 outline-none transition-colors duration-300 focus:bg-white focus:ring-2 focus:ring-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                    placeholder="email@example.com"
                    autoComplete="username"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Password</label>
                  <input
                    type="password"
                    value={credentials.password}
                    onChange={(event) => setCredentials((current) => ({ ...current, password: event.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-slate-900 outline-none transition-colors duration-300 focus:bg-white focus:ring-2 focus:ring-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                    placeholder="Your account password"
                    autoComplete="current-password"
                  />
                </div>

                {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : <p className="text-sm text-cyan-700 dark:text-cyan-300">{statusMessage}</p>}

                <button className="w-full rounded-xl bg-cyan-500 px-4 py-3 font-semibold text-slate-950 transition hover:bg-cyan-400">
                  Enter Dashboard
                </button>
              </form>
            </div>
          </div>

          <div className="rounded-[2rem] border border-slate-200 bg-white p-6 text-slate-900 shadow-xl transition-colors duration-300 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-100 dark:shadow-[0_30px_120px_rgba(2,6,23,0.6)] backdrop-blur">
            <div className="mb-4 space-y-2">
              <h3 className="text-xl font-semibold text-slate-900 dark:text-white">Scan QR ID Card</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">Point a laptop or phone camera at a worker badge to authenticate instantly.</p>
            </div>

            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-50 p-3 transition-colors duration-300 dark:border-white/10 dark:bg-black/30">
              <div id={scannerContainerId} />
            </div>

            <div className="mt-4 rounded-2xl border border-cyan-200 bg-cyan-50 p-4 text-sm text-cyan-800 transition-colors duration-300 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-50">
              {statusMessage}
            </div>
          </div>
        </section>
      ) : (
        <div className="flex justify-center">
          <RegisterEngineer onRegistrationSuccess={() => setCurrentTab('login')} />
        </div>
      )}
    </div>
  );
}
import React from 'react';
import Dashboard from './components/Dashboard';

export default function App() {
  return (
    <main className="min-h-screen bg-slate-900 text-slate-100 p-6">
      <header className="mb-6">
        <h1 className="text-3xl font-semibold">The Pulse — Iligan City Survivability Map</h1>
        <p className="text-sm text-slate-300">Interactive graph-driven disaster response prototype</p>
      </header>

      <Dashboard />
    </main>
  );
}

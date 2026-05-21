import React, { useState } from 'react';
import QRCode from 'qrcode.react';
import { endpoints, fetchJson } from '../lib/api';

export default function RegisterEngineer({ onRegistrationSuccess }) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    employeeId: '',
    password: '',
    confirmPassword: ''
  });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [successData, setSuccessData] = useState(null);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // Validation
    if (!formData.name.trim() || !formData.email.trim() || !formData.employeeId.trim() || !formData.password) {
      setError('All fields are required');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email)) {
      setError('Please enter a valid email address');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetchJson(endpoints.authRegisterEngineer, {
        method: 'POST',
        body: JSON.stringify({
          name: formData.name.trim(),
          email: formData.email.trim(),
          employeeId: formData.employeeId.trim(),
          password: formData.password
        })
      });

      setSuccessData(response.worker);
      setFormData({
        name: '',
        email: '',
        employeeId: '',
        password: '',
        confirmPassword: ''
      });
    } catch (err) {
      setError(err.message || 'Registration could not be completed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const downloadQRCode = () => {
    const qrCodeElement = document.getElementById('engineer-qr-code');
    const canvas = qrCodeElement.querySelector('canvas');
    const image = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = image;
    link.download = `${successData.qrId}.png`;
    link.click();
  };

  if (successData) {
    return (
      <div className="rounded-[2rem] border border-slate-200 bg-white p-8 text-slate-900 shadow-xl transition-colors duration-300 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-100 dark:shadow-[0_30px_120px_rgba(2,6,23,0.6)] backdrop-blur">
        <div className="max-w-xl space-y-6">
          <div>
            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-800 transition-colors duration-300 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200">
              ✓ Registration Complete
            </span>
          </div>

          <div className="space-y-2">
            <h2 className="text-3xl font-semibold text-slate-900 dark:text-white">
              Welcome, {successData.name}!
            </h2>
              <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
              Your Utility Engineer account has been created. Save your QR badge now, then wait for Municipal Administrator approval before your first sign-in.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 transition-colors duration-300 dark:border-white/10 dark:bg-white/5">
            <p className="mb-4 text-sm font-medium text-slate-700 dark:text-slate-300">
              Your QR Badge: <span className="font-mono text-cyan-600 dark:text-cyan-400">{successData.qrId}</span>
            </p>
            <div id="engineer-qr-code" className="flex justify-center p-4 bg-white rounded-lg dark:bg-slate-800">
              <QRCode
                value={successData.qrId}
                size={256}
                level="H"
                includeMargin={true}
                renderAs="canvas"
              />
            </div>
          </div>

          <div className="space-y-3">
            <button
              onClick={downloadQRCode}
              className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-4 py-3 font-semibold text-white transition hover:from-emerald-400 hover:to-cyan-400"
            >
              Download QR Badge
            </button>
            <button
              onClick={() => {
                setSuccessData(null);
                onRegistrationSuccess(successData);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-semibold text-slate-900 transition hover:bg-slate-100 dark:border-white/10 dark:bg-slate-900/60 dark:text-white dark:hover:bg-slate-800"
            >
              Proceed to Login
            </button>
          </div>

          <div className="rounded-2xl border border-cyan-200 bg-cyan-50 p-4 text-sm text-cyan-800 transition-colors duration-300 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-50">
            <p className="font-medium">Next Steps:</p>
            <ul className="mt-2 space-y-1 text-xs">
              <li>• Save your QR badge to your device</li>
              <li>• Wait for Municipal Administrator to activate your engineer account</li>
              <li>• After approval, use your QR badge to sign in instantly</li>
              <li>• As a Utility Engineer, you can view infrastructure and adjust throughput settings</li>
            </ul>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-[2rem] border border-slate-200 bg-white p-8 text-slate-900 shadow-xl transition-colors duration-300 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-100 dark:shadow-[0_30px_120px_rgba(2,6,23,0.6)] backdrop-blur">
      <div className="max-w-xl space-y-5">
        <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-blue-800 transition-colors duration-300 dark:border-blue-400/30 dark:bg-blue-400/10 dark:text-blue-200">
          Utility Engineer Registration
        </span>
        <h2 className="text-3xl font-semibold text-slate-900 sm:text-4xl dark:text-white">
          Create your engineer account
        </h2>
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
          Register as a Utility Engineer to gain access to infrastructure monitoring, dependency viewing, and throughput adjustment tools.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 transition-colors duration-300 dark:border-white/10 dark:bg-slate-900/60">
          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Full Name</label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleInputChange}
              className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-slate-900 outline-none transition-colors duration-300 focus:bg-white focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
              placeholder="John Smith"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Email Address</label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-slate-900 outline-none transition-colors duration-300 focus:bg-white focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
              placeholder="john@pulse.gov.ph"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Employee ID</label>
            <input
              type="text"
              name="employeeId"
              value={formData.employeeId}
              onChange={handleInputChange}
              className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-slate-900 outline-none transition-colors duration-300 focus:bg-white focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
              placeholder="ENG-2024-001"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Password</label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleInputChange}
              className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-slate-900 outline-none transition-colors duration-300 focus:bg-white focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
              placeholder="••••••••"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Confirm Password</label>
            <input
              type="password"
              name="confirmPassword"
              value={formData.confirmPassword}
              onChange={handleInputChange}
              className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-slate-900 outline-none transition-colors duration-300 focus:bg-white focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
              placeholder="••••••••"
              required
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 transition-colors duration-300 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full rounded-xl bg-blue-500 px-4 py-3 font-semibold text-white transition hover:bg-blue-400 disabled:opacity-50"
          >
            {isLoading ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}

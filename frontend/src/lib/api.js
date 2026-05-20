const API_BASE = import.meta.env.VITE_API_BASE_URL;

export const endpoints = {
  authQrLogin: `${API_BASE}/api/auth/qr-login`,
  authPasswordLogin: `${API_BASE}/api/auth/login`,
  authRegisterEngineer: `${API_BASE}/api/auth/register-engineer`,
  adminPendingEngineers: `${API_BASE}/api/admin/pending-engineers`,
  adminApproveEngineer: `${API_BASE}/api/admin/approve-engineer`,
  graph: `${API_BASE}/api/infrastructure/graph`,
  stressTest: `${API_BASE}/api/infrastructure/stress-test`,
  simulate: `${API_BASE}/api/infrastructure/simulate`,
  reset: `${API_BASE}/api/infrastructure/reset`,
  pathfind: `${API_BASE}/api/infrastructure/pathfind`,
  connection: `${API_BASE}/api/infrastructure/connection`,
  gridImpact: `${API_BASE}/api/grid/impact`,
  infrastructure: `${API_BASE}/api/infrastructure`,
  backup: `${API_BASE}/api/backup`
};

export async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || 'Request failed');
  }

  return data;
}
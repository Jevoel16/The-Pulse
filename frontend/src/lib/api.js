const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

export const endpoints = {
  graph: `${API_BASE}/api/infrastructure/graph`,
  stressTest: `${API_BASE}/api/infrastructure/stress-test`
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
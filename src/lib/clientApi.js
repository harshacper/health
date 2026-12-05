'use client';

async function request(method, url, body = undefined, config = {}) {
  let targetUrl = `/api${url}`;
  if (config.params) {
    const qs = new URLSearchParams();
    Object.entries(config.params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const str = qs.toString();
    if (str) targetUrl += (targetUrl.includes('?') ? '&' : '?') + str;
  }

  const headers = {};
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('vitalcare_token');
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (!isFormData && body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(targetUrl, {
    method,
    headers,
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body)
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && url.includes('/auth/me') && typeof window !== 'undefined') {
      localStorage.removeItem('vitalcare_token');
    }
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.response = { status: res.status, data };
    throw err;
  }

  return { data, status: res.status };
}

const api = {
  get: (url, config) => request('GET', url, undefined, config),
  post: (url, body, config) => request('POST', url, body, config),
  put: (url, body, config) => request('PUT', url, body, config),
  patch: (url, body, config) => request('PATCH', url, body, config),
  delete: (url, config) => request('DELETE', url, undefined, config)
};

export default api;

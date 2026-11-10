import axios from 'axios';

const apiClient = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use(config => {
  const token = typeof window === 'undefined' ? null : window.sessionStorage.getItem('investment-app-session');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

apiClient.interceptors.response.use(
  response => response,
  error => {
    const url = axios.isAxiosError(error) ? error.config?.url : undefined;
    const publicAuthEndpoint = url?.startsWith('/auth/login') || url?.startsWith('/auth/setup') || url?.startsWith('/auth/status');
    if (
      typeof window !== 'undefined' &&
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      !publicAuthEndpoint
    ) {
      window.dispatchEvent(new Event('investment-app:session-expired'));
    }
    return Promise.reject(error);
  },
);

export default apiClient;
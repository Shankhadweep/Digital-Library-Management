import axios, { AxiosError } from 'axios';

// Base URL is configurable via the .env file (VITE_API_BASE_URL).
// When empty, Axios makes requests relative to the current host (leveraging the Vite dev server proxy).
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// Helper to get active auth token (scoped strictly to current tab/session)
export const getActiveAuthToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem('lib_auth_token');
};

// Initialize Authorization header from stored token if available
const initialToken = getActiveAuthToken();
if (initialToken) {
  apiClient.defaults.headers.common['Authorization'] = initialToken;
}

// Setup request interceptor to ensure Basic Auth header is attached to every outgoing request
apiClient.interceptors.request.use((config) => {
  const authHeader = getActiveAuthToken();
  if (authHeader && config.headers) {
    if (typeof config.headers.set === 'function') {
      config.headers.set('Authorization', authHeader);
    } else {
      config.headers.Authorization = authHeader;
    }
  }
  return config;
});

// Setup response interceptor for unified error extraction
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    // Specifically intercept /transactions/issue 500 errors (which backend throws when 3-book limit is reached)
    if (error.config?.url?.includes('/transactions/issue') && error.response?.status === 500) {
      return Promise.reject(
        new Error(
          'This user has already issued books more than permitted and he/she will not be allowed to issue books unless the permissible limit is met.'
        )
      );
    }

    let message = 'An unexpected error occurred';
    if (error.response?.data) {
      const data = error.response.data as Record<string, unknown>;
      if (typeof data === 'string') {
        message = data;
      } else if (data.message && typeof data.message === 'string') {
        message = data.message;
      } else if (data.error && typeof data.error === 'string') {
        message = data.error === 'Internal Server Error'
          ? 'Server error occurred. Please verify your input and try again.'
          : `${data.error}: ${data.status || error.response.status}`;
      }
    } else if (error.message) {
      message = error.message;
    }
    return Promise.reject(new Error(message));
  }
);

// Helpers to store / remove Basic Auth tokens
export const setAuthToken = (username: string, pass: string): string => {
  const token = 'Basic ' + btoa(`${username}:${pass}`);
  sessionStorage.setItem('lib_auth_token', token);
  sessionStorage.setItem('lib_auth_user', username);
  // Clear any legacy localStorage items to prevent leaking credentials across sessions
  localStorage.removeItem('lib_auth_token');
  localStorage.removeItem('lib_auth_user');
  apiClient.defaults.headers.common['Authorization'] = token;
  return token;
};

export const clearAuthToken = (): void => {
  sessionStorage.removeItem('lib_auth_token');
  sessionStorage.removeItem('lib_auth_user');
  sessionStorage.removeItem('lib_user_role');
  sessionStorage.removeItem('lib_student_id');

  localStorage.removeItem('lib_auth_token');
  localStorage.removeItem('lib_auth_user');
  localStorage.removeItem('lib_user_role');
  localStorage.removeItem('lib_student_id');
  delete apiClient.defaults.headers.common['Authorization'];
};

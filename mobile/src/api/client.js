import axios from 'axios';
import { useAuthStore } from '../store/useAuthStore';
import { getApiConfig, getBaseHost } from '../config/apiConfig';

export { getBaseHost };

const configState = getApiConfig();

const client = axios.create({
  baseURL: configState.apiUrl || undefined,
  timeout: 15000,
});

client.interceptors.request.use((config) => {
  const currentConfig = getApiConfig();
  if (!currentConfig.configured || !currentConfig.apiUrl) {
    const err = new Error(currentConfig.reason || 'Backend server URL is not configured.');
    err.code = 'API_NOT_CONFIGURED';
    err.userMessage = 'App server configuration is incomplete. Please contact support or update the app.';
    return Promise.reject(err);
  }

  config.baseURL = currentConfig.apiUrl;

  // Only include ngrok header during local development if explicitly testing via ngrok
  if (typeof __DEV__ !== 'undefined' && __DEV__ && currentConfig.baseHost.includes('ngrok')) {
    config.headers['ngrok-skip-browser-warning'] = 'true';
  }

  const token = useAuthStore.getState().token;
  if (token) {
    config.headers['x-auth-token'] = token;
  }

  return config;
});

client.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.code === 'API_NOT_CONFIGURED') {
      return Promise.reject(error);
    }

    if (error.code === 'ECONNABORTED') {
      error.userMessage = 'Request timed out. The server took too long to respond—please try again.';
    } else if (!error.response) {
      error.userMessage =
        'Unable to connect to Metro Buddy servers. Please check your internet connection and try again.';
    } else if (error.response.status >= 500) {
      error.userMessage =
        error.response.data?.error || 'Server is temporarily unavailable. Please try again shortly.';
    } else {
      error.userMessage = error.response.data?.error || error.message;
    }

    return Promise.reject(error);
  }
);

export default client;

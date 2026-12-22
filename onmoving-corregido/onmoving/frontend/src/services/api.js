import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
});

api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Si el token expira o es inválido, cerramos la sesión y volvemos al login
api.interceptors.response.use(
  res => res,
  err => {
    const url = err.config?.url || '';
    const isAuthCall = url.startsWith('/auth/login') || url.startsWith('/auth/register');
    if (err.response?.status === 401 && !isAuthCall && localStorage.getItem('token')) {
      localStorage.removeItem('token');
      const path = window.location.pathname;
      if (path !== '/login' && path !== '/register' && !path.startsWith('/track/')) {
        window.location.assign('/login');
      }
    }
    return Promise.reject(err);
  }
);

// Mensaje legible para mostrar al usuario
export function getErrorMessage(err, fallback = 'Ocurrió un error. Intenta nuevamente.') {
  const data = err.response?.data;
  if (data?.filas?.length) {
    const detalle = data.filas.slice(0, 5).map(f => `fila ${f.fila}: ${f.errores.join(', ')}`).join(' | ');
    return `${data.error} ${detalle}`;
  }
  if (data?.error) return data.error;
  if (!err.response) return 'No se pudo conectar con el servidor. ¿Está corriendo el backend?';
  return fallback;
}

export default api;

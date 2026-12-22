import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Truck } from 'lucide-react';
import { getErrorMessage } from '../services/api';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const user = await login(email, password);
      if (user.role === 'DRIVER') navigate('/driver');
      else navigate('/');
    } catch (err) {
      setError(getErrorMessage(err, 'Error al iniciar sesión'));
    }
  };

  return (
    <div className="min-h-screen bg-black flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-zinc-900 p-8 rounded-2xl border border-neon/30">
        <div className="text-center mb-8">
          <Truck className="w-16 h-16 text-neon mx-auto mb-4" />
          <h1 className="text-3xl font-bold text-neon">OnMoving</h1>
          <p className="text-zinc-400 mt-2">En movimiento. Siempre contigo.</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <div className="bg-red-500/20 text-red-400 p-3 rounded">{error}</div>}
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className="w-full bg-black border border-zinc-700 rounded-lg px-4 py-3 focus:border-neon outline-none"
            required
          />
          <input
            type="password"
            placeholder="Contraseña"
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="w-full bg-black border border-zinc-700 rounded-lg px-4 py-3 focus:border-neon outline-none"
            required
          />
          <button type="submit" className="w-full bg-neon text-black font-bold py-3 rounded-lg hover:bg-neon/90 neon-glow">
            Ingresar
          </button>
        </form>
        <p className="text-center mt-6 text-sm text-zinc-400">
          ¿No tienes cuenta? <Link to="/register" className="text-neon">Regístrate</Link>
        </p>
        <p className="text-center mt-2 text-xs text-zinc-500">
          Demo: cliente@onmoving.cl / demo123
        </p>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { getErrorMessage } from '../services/api';

export default function Register() {
  const [form, setForm] = useState({ email: '', password: '', name: '', phone: '', company: '' });
  const [error, setError] = useState('');
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await register(form); // el rol lo define el servidor: siempre CLIENT
      navigate('/');
    } catch (err) {
      setError(getErrorMessage(err, 'Error al registrarse'));
    }
  };

  const input = 'w-full bg-black border border-zinc-700 rounded-lg px-4 py-3 focus:border-neon outline-none';

  return (
    <div className="min-h-screen bg-black flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-zinc-900 p-8 rounded-2xl border border-neon/30">
        <h1 className="text-2xl font-bold text-neon text-center mb-6">Crear cuenta OnMoving</h1>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <div className="bg-red-500/20 text-red-400 p-3 rounded">{error}</div>}
          <input name="name" placeholder="Nombre completo" value={form.name} onChange={handleChange} className={input} required />
          <input name="email" type="email" placeholder="Email" value={form.email} onChange={handleChange} className={input} required />
          <input name="password" type="password" placeholder="Contraseña (mínimo 8 caracteres)" minLength={8} value={form.password} onChange={handleChange} className={input} required />
          <input name="phone" placeholder="Teléfono" value={form.phone} onChange={handleChange} className={input} />
          <input name="company" placeholder="Empresa (opcional)" value={form.company} onChange={handleChange} className={input} />
          <button type="submit" className="w-full bg-neon text-black font-bold py-3 rounded-lg">Registrarse</button>
        </form>
        <p className="text-center mt-4 text-sm"><Link to="/login" className="text-neon">Ya tengo cuenta</Link></p>
      </div>
    </div>
  );
}

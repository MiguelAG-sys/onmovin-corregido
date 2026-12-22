import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';
import { statusLabel } from '../utils/status';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/dashboard').then(res => setStats(res.data)).catch(err => setError(getErrorMessage(err)));
  }, []);

  if (error) return <div className="bg-red-500/20 text-red-400 p-3 rounded">{error}</div>;
  if (!stats) return <div>Cargando métricas...</div>;

  return (
    <div>
      <h1 className="text-2xl font-bold text-neon mb-6">Dashboard Administrativo</h1>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
        <div className="bg-zinc-900 p-4 rounded-xl text-center"><p className="text-3xl font-bold text-neon">{stats.total}</p><p>Total</p></div>
        <div className="bg-zinc-900 p-4 rounded-xl text-center"><p className="text-3xl font-bold text-yellow-400">{stats.pending}</p><p>Pendientes</p></div>
        <div className="bg-zinc-900 p-4 rounded-xl text-center"><p className="text-3xl font-bold text-blue-400">{stats.inTransit}</p><p>En ruta</p></div>
        <div className="bg-zinc-900 p-4 rounded-xl text-center"><p className="text-3xl font-bold text-green-400">{stats.delivered}</p><p>Entregados</p></div>
        <div className="bg-zinc-900 p-4 rounded-xl text-center"><p className="text-3xl font-bold text-red-400">{stats.failed}</p><p>Fallidos</p></div>
      </div>
      <h2 className="text-xl mb-3">Actividad reciente</h2>
      <div className="space-y-2">
        {stats.recent.map((p, i) => (
          <div key={i} className="bg-zinc-900 p-3 rounded flex justify-between">
            <span className="font-mono text-neon">{p.trackingNumber}</span>
            <span>{statusLabel(p.status)}</span>
            <span className="text-zinc-400 text-sm">{new Date(p.updatedAt).toLocaleString()}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

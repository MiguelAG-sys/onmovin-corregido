import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import api from '../services/api';
import { Package, Truck, CheckCircle } from 'lucide-react';
import { statusLabel } from '../utils/status';

export default function Dashboard() {
  const { user } = useAuth();
  const [packages, setPackages] = useState([]);

  useEffect(() => {
    if (user?.role === 'CLIENT') {
      api.get('/packages/my').then(res => setPackages(res.data.slice(0, 5))).catch(() => {});
    }
  }, [user]);

  return (
    <div>
      <h1 className="text-3xl font-bold text-neon mb-2">Bienvenido, {user?.name}</h1>
      <p className="text-zinc-400 mb-8">En movimiento. Siempre contigo. — Zona Metropolitana de Chile</p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-zinc-900 p-6 rounded-xl border border-neon/20">
          <Package className="text-neon w-10 h-10 mb-2" />
          <p className="text-2xl font-bold">{packages.length}</p>
          <p className="text-zinc-400">Paquetes recientes</p>
        </div>
        <div className="bg-zinc-900 p-6 rounded-xl border border-neon/20">
          <Truck className="text-neon w-10 h-10 mb-2" />
          <p className="text-2xl font-bold">Primera + Última milla</p>
          <p className="text-zinc-400">Logística segura</p>
        </div>
        <div className="bg-zinc-900 p-6 rounded-xl border border-neon/20">
          <CheckCircle className="text-neon w-10 h-10 mb-2" />
          <p className="text-2xl font-bold">Tiempo real</p>
          <p className="text-zinc-400">Seguimiento y notificaciones</p>
        </div>
      </div>

      {user?.role === 'CLIENT' && (
        <div>
          <h2 className="text-xl font-semibold mb-4">Tus últimos paquetes</h2>
          <div className="space-y-3">
            {packages.map(p => (
              <div key={p.id} className="bg-zinc-900 p-4 rounded-lg flex justify-between items-center">
                <div>
                  <p className="font-mono text-neon">{p.trackingNumber}</p>
                  <p className="text-sm text-zinc-400">{p.recipientName} — {statusLabel(p.status)}</p>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs ${p.status === 'DELIVERED' ? 'bg-green-500/20 text-green-400' : 'bg-yellow-500/20 text-yellow-400'}`}>
                  {statusLabel(p.status)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {user?.role === 'DRIVER' && (
        <div className="bg-neon/10 border border-neon p-6 rounded-xl text-center">
          <p className="text-xl">Accede a <Link to="/driver" className="text-neon underline">Mis Rutas</Link> para comenzar el reparto.</p>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../services/api';
import { io } from 'socket.io-client';
import { statusLabel } from '../utils/status';

export default function Tracking() {
  const { tracking } = useParams();
  const [pkg, setPkg] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/packages/track/${tracking}`)
      .then(res => setPkg(res.data))
      .catch(() => setError('Paquete no encontrado'));

    // Mismo origen por defecto (proxy de Vite en desarrollo); URL absoluta solo si VITE_API_URL la define
    const apiUrl = import.meta.env.VITE_API_URL;
    const socketUrl = apiUrl && apiUrl.startsWith('http') ? apiUrl.replace(/\/api\/?$/, '') : null;
    const socket = socketUrl ? io(socketUrl) : io();
    socket.emit('join-tracking', tracking);
    socket.on('connect', () => socket.emit('join-tracking', tracking));
    socket.on('status-update', (data) => {
      if (data.trackingNumber === tracking) {
        // Recarga el historial completo cuando cambia el estado
        api.get(`/packages/track/${tracking}`).then(res => setPkg(res.data)).catch(() => {});
      }
    });
    return () => socket.disconnect();
  }, [tracking]);

  if (error) return <div className="text-center text-red-400 mt-20">{error}</div>;
  if (!pkg) return <div className="text-center text-neon mt-20">Cargando...</div>;

  return (
    <div className="max-w-2xl mx-auto mt-10 px-4">
      <h1 className="text-3xl font-bold text-neon mb-2">Seguimiento</h1>
      <p className="font-mono text-xl mb-6">{pkg.trackingNumber}</p>
      <div className="bg-zinc-900 p-6 rounded-xl space-y-4">
        <p><strong>Destinatario:</strong> {pkg.recipientName}</p>
        <p><strong>Estado actual:</strong> <span className="text-neon">{statusLabel(pkg.status)}</span></p>
        <h3 className="font-semibold mt-4">Historial</h3>
        <div className="space-y-2">
          {pkg.events?.map(e => (
            <div key={e.id} className="text-sm border-l-2 border-neon pl-3">
              <p className="text-neon">{statusLabel(e.status)}</p>
              <p className="text-zinc-400">{e.message} — {new Date(e.createdAt).toLocaleString()}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

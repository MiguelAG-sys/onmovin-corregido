import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';

export default function Warehouse() {
  const [packages, setPackages] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    return api.get('/packages', { params: { status: 'PENDING' } })
      .then(res => { setPackages(res.data); setError(''); })
      .catch(err => setError(getErrorMessage(err, 'No se pudieron cargar los paquetes')))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const receive = async (id) => {
    try {
      await api.patch(`/packages/${id}/status`, { status: 'IN_WAREHOUSE', message: 'Recibido y verificado en bodega' });
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo actualizar el paquete'));
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-neon mb-4">Operación Bodega</h1>
      <p className="text-zinc-400 mb-6">Verifica etiquetado, embalaje y clasifica paquetes. Descripción visible solo aquí.</p>
      {error && <div className="bg-red-500/20 text-red-400 p-3 rounded mb-4">{error}</div>}
      {loading && <p className="text-zinc-400">Cargando...</p>}
      {!loading && packages.length === 0 && <p className="text-zinc-400">No hay paquetes pendientes de recepción.</p>}
      <div className="space-y-3">
        {packages.map(p => (
          <div key={p.id} className="bg-zinc-900 p-4 rounded-lg flex justify-between items-start gap-4">
            <div>
              <p className="font-mono text-neon">{p.trackingNumber} — {p.type}</p>
              <p>{p.recipientName}</p>
              <p className="text-sm text-zinc-400">{p.recipientAddress}</p>
              <p className="text-sm text-zinc-400">Desc: {p.description || 'Sin descripción'}</p>
            </div>
            <button onClick={() => receive(p.id)} className="bg-neon text-black px-3 py-1 rounded text-sm shrink-0">Recibir</button>
          </div>
        ))}
      </div>
    </div>
  );
}

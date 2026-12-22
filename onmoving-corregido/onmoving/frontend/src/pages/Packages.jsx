import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';
import { Plus, Upload } from 'lucide-react';
import { statusLabel } from '../utils/status';

const EMPTY = { recipientName: '', recipientPhone: '', recipientAddress: '', recipientRut: '', weight: '', description: '' };

export default function Packages() {
  const [packages, setPackages] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const load = () => api.get('/packages/my')
    .then(res => setPackages(res.data))
    .catch(err => setError(getErrorMessage(err, 'No se pudieron cargar los paquetes')));

  useEffect(() => { load(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(''); setInfo('');
    try {
      const res = await api.post('/packages', form);
      setInfo(`Paquete ${res.data.trackingNumber} registrado (${res.data.type}).`);
      setShowForm(false);
      setForm(EMPTY);
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleBulk = async (e) => {
    e.preventDefault();
    if (!file) { setError('Selecciona un archivo .xlsx, .xls o .csv'); return; }
    setError(''); setInfo('');
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await api.post('/packages/bulk', fd);
      setInfo(`Carga masiva exitosa: ${res.data.created} paquetes creados.`);
      setFile(null);
      e.target.reset();
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const field = 'bg-black border border-zinc-700 rounded px-3 py-2';

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-neon">Gestión de Paquetes</h1>
        <div className="flex gap-3">
          <button onClick={() => setShowForm(!showForm)} className="bg-neon text-black px-4 py-2 rounded-lg flex items-center gap-2">
            <Plus className="w-4 h-4" /> Nuevo
          </button>
        </div>
      </div>

      {error && <div className="bg-red-500/20 text-red-400 p-3 rounded mb-4">{error}</div>}
      {info && <div className="bg-green-500/20 text-green-400 p-3 rounded mb-4">{info}</div>}

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-zinc-900 p-6 rounded-xl mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <input placeholder="Nombre destinatario" value={form.recipientName} onChange={e => setForm({ ...form, recipientName: e.target.value })} className={field} required />
          <input placeholder="Teléfono" value={form.recipientPhone} onChange={e => setForm({ ...form, recipientPhone: e.target.value })} className={field} required />
          <input placeholder="Dirección" value={form.recipientAddress} onChange={e => setForm({ ...form, recipientAddress: e.target.value })} className={`${field} md:col-span-2`} required />
          <input placeholder="RUT destinatario (opcional, ej: 12.345.678-5)" value={form.recipientRut} onChange={e => setForm({ ...form, recipientRut: e.target.value })} className={field} />
          <input type="number" step="0.1" min="0.1" placeholder="Peso (kg)" value={form.weight} onChange={e => setForm({ ...form, weight: e.target.value })} className={field} required />
          <input placeholder="Descripción (confidencial, solo bodega)" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className={`${field} md:col-span-2`} />
          <button type="submit" className="bg-neon text-black py-2 rounded md:col-span-2">Registrar paquete</button>
        </form>
      )}

      <form onSubmit={handleBulk} className="bg-zinc-900 p-4 rounded-xl mb-2 flex flex-wrap gap-3 items-center">
        <Upload className="text-neon" />
        <input type="file" accept=".xlsx,.xls,.csv" onChange={e => setFile(e.target.files[0])} className="text-sm" />
        <button type="submit" className="bg-neon text-black px-4 py-2 rounded">Carga masiva</button>
      </form>
      <p className="text-xs text-zinc-500 mb-6">Columnas: nombre, telefono, direccion, peso (kg), rut (opcional), descripcion (opcional). Máx. 500 filas. Si una fila tiene errores no se crea ninguna.</p>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-700 text-left text-neon">
              <th className="py-2">Tracking</th>
              <th>Destinatario</th>
              <th>Dirección</th>
              <th>Peso</th>
              <th>Tipo</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {packages.map(p => (
              <tr key={p.id} className="border-b border-zinc-800">
                <td className="py-3 font-mono text-neon">{p.trackingNumber}</td>
                <td>{p.recipientName}</td>
                <td className="max-w-xs truncate">{p.recipientAddress}</td>
                <td>{p.weight} kg</td>
                <td><span className={`px-2 py-1 rounded text-xs ${p.type === 'XL' ? 'bg-orange-500/20 text-orange-400' : 'bg-blue-500/20 text-blue-400'}`}>{p.type}</span></td>
                <td>{statusLabel(p.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

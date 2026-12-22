import { useEffect, useState, useRef } from 'react';
import api, { getErrorMessage } from '../services/api';
import { Html5QrcodeScanner } from 'html5-qrcode';
import SignatureCanvas from 'react-signature-canvas';
import { statusLabel } from '../utils/status';

// Devuelve la ubicación actual o { lat: null, lng: null } si no hay permiso / GPS
const getLocation = () => new Promise(resolve => {
  if (!navigator.geolocation) return resolve({ lat: null, lng: null });
  navigator.geolocation.getCurrentPosition(
    pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
    () => resolve({ lat: null, lng: null }),
    { enableHighAccuracy: true, timeout: 8000 }
  );
});

export default function DriverApp() {
  const [routes, setRoutes] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [selectedPkg, setSelectedPkg] = useState(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const sigRef = useRef();

  const loadRoutes = () => api.get('/routes/my')
    .then(res => setRoutes(res.data))
    .catch(err => setError(getErrorMessage(err, 'No se pudieron cargar tus rutas')));

  useEffect(() => { loadRoutes(); }, []);

  useEffect(() => {
    if (!scanning) return;
    const scanner = new Html5QrcodeScanner('qr-reader', { fps: 10, qrbox: 250 }, false);
    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      scanner.clear().catch(() => {});
    };
    scanner.render(async (text) => {
      const tracking = text.trim().split('/').pop();
      stop();
      setScanning(false);
      try {
        const res = await api.post('/packages/scan', { trackingNumber: tracking, action: 'scan' });
        setSelectedPkg(res.data.package);
        setError('');
      } catch (err) {
        setError(getErrorMessage(err, 'No se pudo validar el paquete'));
      }
    }, () => {});
    return stop;
  }, [scanning]);

  const handleDeliver = async () => {
    if (!selectedPkg) return;
    if (!sigRef.current || sigRef.current.isEmpty()) {
      setError('Pide la firma del destinatario antes de confirmar la entrega.');
      return;
    }
    setError(''); setInfo('');
    try {
      const { lat, lng } = await getLocation();
      await api.patch(`/packages/${selectedPkg.id}/status`, {
        status: 'DELIVERED',
        signature: sigRef.current.toDataURL('image/png'),
        lat, lng,
        message: 'Entregado con prueba'
      });
      setInfo(`Entrega registrada: ${selectedPkg.trackingNumber}`);
      setSelectedPkg(null);
      loadRoutes();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleFail = async () => {
    if (!selectedPkg) return;
    setError(''); setInfo('');
    try {
      const { lat, lng } = await getLocation();
      await api.patch(`/packages/${selectedPkg.id}/status`, {
        status: 'FAILED',
        lat, lng,
        failedReason: 'No se encontró destinatario',
        message: 'Intento fallido con geolocalización'
      });
      setInfo(`Intento fallido registrado: ${selectedPkg.trackingNumber}`);
      setSelectedPkg(null);
      loadRoutes();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-neon mb-4">App Chofer — OnMoving</h1>
      <p className="text-zinc-400 mb-6">Escanea el QR del paquete para iniciar o confirmar entrega.</p>

      {error && <div className="bg-red-500/20 text-red-400 p-3 rounded mb-4">{error}</div>}
      {info && <div className="bg-green-500/20 text-green-400 p-3 rounded mb-4">{info}</div>}

      <button onClick={() => setScanning(!scanning)} className="bg-neon text-black px-6 py-3 rounded-lg font-bold mb-6">
        {scanning ? 'Cancelar escaneo' : 'Escanear QR'}
      </button>
      {scanning && <div id="qr-reader" className="mb-6 max-w-md mx-auto"></div>}

      {selectedPkg && (
        <div className="bg-zinc-900 p-6 rounded-xl mb-6">
          <h2 className="text-neon font-mono text-xl">{selectedPkg.trackingNumber}</h2>
          <p>{selectedPkg.recipientName} — {selectedPkg.recipientAddress}</p>
          <p>Tel: {selectedPkg.recipientPhone}</p>
          <p className="text-sm text-zinc-400">Estado: {statusLabel(selectedPkg.status)}</p>
          <div className="mt-4">
            <p className="mb-2">Firma del destinatario:</p>
            <SignatureCanvas ref={sigRef} penColor="#000000" canvasProps={{ width: 500, height: 160, className: 'bg-white rounded max-w-full' }} />
            <button onClick={() => sigRef.current?.clear()} className="text-xs text-zinc-400 mt-1">Limpiar</button>
          </div>
          <div className="flex gap-3 mt-4">
            <button onClick={handleDeliver} className="bg-green-500 text-black px-4 py-2 rounded">Confirmar entrega</button>
            <button onClick={handleFail} className="bg-red-500 text-white px-4 py-2 rounded">No entrega</button>
          </div>
        </div>
      )}

      <h2 className="text-xl mb-3">Rutas asignadas</h2>
      {routes.length === 0 && <p className="text-zinc-400">No tienes rutas activas.</p>}
      {routes.map(r => (
        <div key={r.id} className="bg-zinc-900 p-4 rounded-lg mb-3">
          <p className="font-semibold">{r.name} — {new Date(r.date).toLocaleDateString()}</p>
          <ul className="mt-2 space-y-1 text-sm">
            {r.packages.map(p => (
              <li key={p.id} className="flex justify-between gap-4">
                <span>{p.trackingNumber} — {p.recipientName}</span>
                <span className="text-neon">{statusLabel(p.status)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

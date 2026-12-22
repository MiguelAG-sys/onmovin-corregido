import { Outlet, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Truck, Package, MapPin, Users, LogOut, Home } from 'lucide-react';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      <header className="bg-black border-b border-neon/30 px-6 py-4 flex justify-between items-center">
        <Link to="/" className="text-2xl font-bold text-neon flex items-center gap-2">
          <Truck className="w-8 h-8" />
          OnMoving
        </Link>
        <div className="flex items-center gap-4">
          <span className="text-sm text-neon">{user?.name} ({user?.role})</span>
          <button onClick={handleLogout} className="text-white hover:text-neon flex items-center gap-1">
            <LogOut className="w-4 h-4" /> Salir
          </button>
        </div>
      </header>
      <nav className="bg-zinc-900 px-6 py-3 flex gap-6 text-sm overflow-x-auto">
        <Link to="/" className="hover:text-neon flex items-center gap-1"><Home className="w-4 h-4" /> Inicio</Link>
        {(user?.role === 'CLIENT' || user?.role === 'ADMIN' || user?.role === 'WAREHOUSE') && (
          <Link to="/packages" className="hover:text-neon flex items-center gap-1"><Package className="w-4 h-4" /> Paquetes</Link>
        )}
        {user?.role === 'DRIVER' && (
          <Link to="/driver" className="hover:text-neon flex items-center gap-1"><MapPin className="w-4 h-4" /> Mis Rutas</Link>
        )}
        {(user?.role === 'WAREHOUSE' || user?.role === 'ADMIN') && (
          <Link to="/warehouse" className="hover:text-neon">Bodega</Link>
        )}
        {user?.role === 'ADMIN' && (
          <Link to="/admin" className="hover:text-neon flex items-center gap-1"><Users className="w-4 h-4" /> Admin</Link>
        )}
      </nav>
      <main className="flex-1 p-6">
        <Outlet />
      </main>
      <footer className="text-center py-4 text-xs text-zinc-500 border-t border-zinc-800">
        OnMoving — En movimiento. Siempre contigo. | Zona Metropolitana de Chile
      </footer>
    </div>
  );
}

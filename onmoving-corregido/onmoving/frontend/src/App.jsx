import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Packages from './pages/Packages';
import Tracking from './pages/Tracking';
import DriverApp from './pages/DriverApp';
import AdminDashboard from './pages/AdminDashboard';
import Warehouse from './pages/Warehouse';
import Layout from './components/Layout';

function PrivateRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex items-center justify-center h-screen bg-black text-neon">Cargando...</div>;
  if (!user) return <Navigate to="/login" />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" />;
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/track/:tracking" element={<Tracking />} />
      <Route path="/" element={<Layout />}>
        <Route index element={
          <PrivateRoute>
            <Dashboard />
          </PrivateRoute>
        } />
        <Route path="packages" element={
          <PrivateRoute roles={['CLIENT', 'ADMIN', 'WAREHOUSE']}>
            <Packages />
          </PrivateRoute>
        } />
        <Route path="driver" element={
          <PrivateRoute roles={['DRIVER']}>
            <DriverApp />
          </PrivateRoute>
        } />
        <Route path="admin" element={
          <PrivateRoute roles={['ADMIN']}>
            <AdminDashboard />
          </PrivateRoute>
        } />
        <Route path="warehouse" element={
          <PrivateRoute roles={['WAREHOUSE', 'ADMIN']}>
            <Warehouse />
          </PrivateRoute>
        } />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

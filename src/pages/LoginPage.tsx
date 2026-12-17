import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { login, isLoading, error } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await login(email, password);
    const state = useAuthStore.getState();
    if (!state.error) {
      navigate(state.user?.role === 'staff' ? '/tpv' : '/admin');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-beige">
      <div className="bg-white p-8 w-full max-w-sm shadow-sm">
        <h1 className="text-2xl font-bold mb-1 text-center">Tienda IA</h1>
        <p className="text-sm text-gray-500 text-center mb-6">Acceso seguro al TPV y administración</p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              className="input-field"
              placeholder="admin@tiendaia.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Contraseña</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              className="input-field"
            />
          </div>
          {error && <p className="text-red-500 text-sm">{error}</p>}
          <button type="submit" disabled={isLoading} className="btn-primary w-full">
            {isLoading ? 'Iniciando sesión...' : 'Entrar'}
          </button>
        </form>
        <div className="mt-4 flex justify-center gap-4 text-xs text-gray-400">
          <a href="/tienda" className="hover:underline">Tienda</a>
          <a href="/tpv" className="hover:underline">TPV</a>
        </div>
      </div>
    </div>
  );
}

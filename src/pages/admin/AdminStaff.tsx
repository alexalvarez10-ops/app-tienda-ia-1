import { useState, type FormEvent } from 'react';
import { UserPlus } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { showToast } from '@/components/ui/Toast';
import { useAuthStore } from '@/store/authStore';
import { useUsers } from '@/hooks/useAdmin';

export default function AdminStaff() {
  const { users, addUser, setUserActive } = useUsers();
  const currentUser = useAuthStore((state) => state.user);
  const [isAdding, setIsAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const submitNewEmployee = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await addUser({ name, email, password });
      setName('');
      setEmail('');
      setPassword('');
      setIsAdding(false);
      showToast.success('Cuenta de empleado creada y activada.');
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'No se pudo crear la cuenta.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (userId: string, active: boolean) => {
    setUpdatingUserId(userId);
    try {
      await setUserActive(userId, !active);
      showToast.success(active ? 'Cuenta de empleado desactivada.' : 'Cuenta de empleado activada.');
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'No se pudo actualizar la cuenta.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const staff = users.filter((user) => user.role === 'staff');

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold">Personal ({staff.length})</h1>
          <p className="mt-1 text-sm text-gray-500">
            Las cuentas y permisos se administran mediante Firebase Authentication.
          </p>
        </div>
        <button type="button" onClick={() => setIsAdding(true)} className="btn-primary inline-flex items-center gap-2">
          <UserPlus className="h-4 w-4" />
          Añadir empleado
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-gray-200 bg-gray-50">
            <tr>
              {['Nombre', 'Correo electrónico', 'Rol', 'Estado', 'Acciones'].map((heading) => (
                <th key={heading} className="px-4 py-3 text-left font-medium text-gray-600">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {staff.map((user) => (
              <tr key={user.id}>
                <td className="px-4 py-3 font-medium">{user.name}</td>
                <td className="px-4 py-3 text-gray-600">{user.email}</td>
                <td className="px-4 py-3 capitalize">{user.role}</td>
                <td className="px-4 py-3">
                  <span className={user.active ? 'text-green-700' : 'text-gray-500'}>
                    {user.active ? 'Activo' : 'Desactivado'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    disabled={user.id === currentUser?.id || updatingUserId === user.id}
                    onClick={() => void toggleActive(user.id, user.active === true)}
                    className="text-xs text-blue-700 hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {updatingUserId === user.id ? 'Actualizando…' : user.active ? 'Desactivar' : 'Activar'}
                  </button>
                </td>
              </tr>
            ))}
            {staff.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                  No hay empleados registrados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal isOpen={isAdding} onClose={() => setIsAdding(false)} title="Añadir empleado" maxWidthClass="max-w-lg">
        <form onSubmit={(event) => void submitNewEmployee(event)} className="space-y-4">
          <label className="block text-sm font-medium text-gray-700">
            Nombre
            <input
              required
              minLength={2}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded border border-gray-300 px-3 py-2"
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Correo electrónico
            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full rounded border border-gray-300 px-3 py-2"
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Contraseña inicial (mínimo 12 caracteres)
            <input
              required
              type="password"
              minLength={12}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded border border-gray-300 px-3 py-2"
            />
          </label>
          <p className="text-xs text-gray-500">
            Entrega la contraseña inicial al empleado de forma segura. No se guarda en Firestore.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setIsAdding(false)} className="border border-gray-300 px-4 py-2 text-sm">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">
              {saving ? 'Creando…' : 'Crear cuenta'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import { useConfig, type ExtendedStoreConfig } from '@/hooks/useAdmin';
import { uploadImage } from '@/lib/firebase/storage';
import { migrateLegacyData } from '@/lib/firebase/migration';
import { showToast } from '@/components/ui/Toast';

const TEXT_FIELDS: {
  key: keyof ExtendedStoreConfig;
  label: string;
}[] = [
  { key: 'storeName', label: 'Nombre del negocio' },
  { key: 'razonSocial', label: 'Razón social' },
  { key: 'nif', label: 'NIF / CIF' },
  { key: 'storeAddress', label: 'Dirección' },
  { key: 'postalCode', label: 'Código postal' },
  { key: 'city', label: 'Ciudad' },
  { key: 'province', label: 'Provincia' },
  { key: 'country', label: 'País' },
  { key: 'storePhone', label: 'Teléfono' },
  { key: 'storeEmail', label: 'Correo electrónico' },
];

export default function AdminSettings() {
  const { config, loading, saveConfig } = useConfig();
  const [form, setForm] = useState<ExtendedStoreConfig>(config);
  const [saving, setSaving] = useState(false);
  const [migrating, setMigrating] = useState(false);

  useEffect(() => setForm(config), [config]);

  const updateText = (key: keyof ExtendedStoreConfig, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const status = await saveConfig(form);
      showToast.success(
        status === 'saved'
          ? 'Configuración guardada en Firebase.'
          : 'Configuración guardada localmente; pendiente de sincronización.'
      );
    } catch (error) {
      showToast.error(
        error instanceof Error ? error.message : 'No se pudo guardar la configuración.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const logoUrl = await uploadImage(file, `business/logo-${Date.now()}`);
      setForm((current) => ({ ...current, logoUrl }));
      showToast.success('Logotipo subido a Firebase Storage.');
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'No se pudo subir el logotipo.');
    }
  };

  const handleMigration = async () => {
    setMigrating(true);
    try {
      const result = await migrateLegacyData();
      const imported = result.local.reduce((sum, item) => sum + item.inserted, 0);
      const verified = result.local.reduce((sum, item) => sum + item.verified, 0);
      showToast.success(
        `Migración verificada: ${imported} registros nuevos; ${verified} comprobados; ${result.costs.moved} costes privados separados. Los datos de origen se conservaron.`
      );
    } catch (error) {
      showToast.error(
        error instanceof Error
          ? `Migración incompleta: ${error.message}`
          : 'No se pudo completar la migración.'
      );
    } finally {
      setMigrating(false);
    }
  };

  if (loading) {
    return <p className="text-sm text-gray-500">Cargando configuración de Firebase…</p>;
  }

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-bold">Ajustes</h1>
        <p className="mt-1 text-sm text-gray-500">
          La configuración del negocio se sincroniza con los dispositivos del equipo.
        </p>
      </section>

      <form
        onSubmit={(event) => void handleSave(event)}
        className="max-w-3xl space-y-6 rounded-lg border border-gray-200 bg-white p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {TEXT_FIELDS.map(({ key, label }) => (
            <label key={key} className="block text-sm font-medium text-gray-700">
              {label}
              <input
                type={key === 'storeEmail' ? 'email' : 'text'}
                value={String(form[key] ?? '')}
                onChange={(event) => updateText(key, event.target.value)}
                className="mt-1 w-full rounded border border-gray-300 px-3 py-2"
              />
            </label>
          ))}
          <label className="block text-sm font-medium text-gray-700">
            Impuesto (porcentaje)
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={form.taxRate * 100}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  taxRate: Number(event.target.value) / 100,
                }))
              }
              className="mt-1 w-full rounded border border-gray-300 px-3 py-2"
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Moneda
            <input
              value={form.currency}
              maxLength={3}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  currency: event.target.value.toUpperCase(),
                }))
              }
              className="mt-1 w-full rounded border border-gray-300 px-3 py-2"
            />
          </label>
        </div>

        <fieldset className="flex flex-wrap gap-5">
          <legend className="mb-2 text-sm font-semibold">Métodos de pago habilitados</legend>
          {Object.entries(form.paymentMethods).map(([method, enabled]) => (
            <label key={method} className="flex items-center gap-2 text-sm capitalize">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    paymentMethods: {
                      ...current.paymentMethods,
                      [method]: event.target.checked,
                    },
                  }))
                }
              />
              {method}
            </label>
          ))}
        </fieldset>

        <div className="flex flex-wrap items-center gap-4">
          {form.logoUrl && (
            <img src={form.logoUrl} alt="Logotipo del negocio" className="h-14 max-w-36 object-contain" />
          )}
          <label className="text-sm font-medium text-gray-700">
            Logotipo
            <input
              type="file"
              accept="image/*"
              onChange={(event) => void handleLogoUpload(event.target.files?.[0])}
              className="mt-1 block text-sm"
            />
          </label>
        </div>

        <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">
          {saving ? 'Guardando…' : 'Guardar configuración'}
        </button>
      </form>

      <section className="max-w-3xl rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="text-lg font-semibold">Migración de datos existentes</h2>
        <p className="mt-1 text-sm text-gray-600">
          Importa datos locales y de Realtime Database sin borrar las fuentes. Los IDs se conservan,
          se evitan duplicados y los costes de compra se guardan fuera del catálogo público. Las cuentas
          heredadas quedan desactivadas hasta que se vinculen a Authentication.
        </p>
        <button
          type="button"
          onClick={() => void handleMigration()}
          disabled={migrating}
          className="mt-4 rounded bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {migrating ? 'Migrando y verificando…' : 'Migrar datos a Firebase'}
        </button>
      </section>
    </div>
  );
}

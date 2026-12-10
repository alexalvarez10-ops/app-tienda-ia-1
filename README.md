# Tienda IA

Aplicación de demostración para una tienda de moda escolar. Incluye TPV, tienda online y administración.

## Desarrollo local

Requisitos: Node.js y npm.

```bash
npm install
npm run dev
```

La ruta `/` abre el TPV; `/tienda` abre la tienda y `/admin` la administración.
Para comprobar una compilación de producción, ejecuta `npm run build`.

## Despliegue en Vercel

Importa este repositorio en Vercel con el preset **Vite**. El directorio de salida es `dist`; no se necesitan comandos de instalación o compilación personalizados.

## Firebase

La aplicación está conectada a **Firebase** (proyecto `tpvtienda-98584`) usando:
- **Firebase App & Analytics** (`src/lib/firebase/client.ts`)
- **Realtime Database** (`src/lib/firebase/inventory.ts`) para sincronizar el inventario en tiempo real y descontar varias variantes de forma atómica. Usa la instancia gratuita de este proyecto en el plan Spark; `VITE_FIREBASE_DATABASE_URL` puede sobreescribirse si cambia la URL.
- **Cloud Firestore** (`src/lib/firebase/firestore.ts`) para productos, categorías, configuración, promociones, usuarios y otros datos no relacionados con el inventario. La sincronización del stock no depende de que Firestore esté creado.
- **Firebase Authentication** (`src/store/authStore.ts`) para iniciar sesión con email y contraseña. El acceso demo usa sesiones anónimas para que las reglas seguras de inventario también funcionen durante las pruebas.

Las reglas de Realtime Database están en `database.rules.json` y solo permiten leer/escribir el nodo `inventory` a usuarios autenticados. Publícalas desde la consola de Firebase o con `firebase deploy --only database --project tpvtienda-98584`. Para probar el acceso demo, activa el proveedor **Anónimo** en Firebase Authentication; para producción, activa Email/Password y usa cuentas reales. Si usas otra instancia, define `VITE_FIREBASE_DATABASE_URL` en `.env.local` y en Vercel (ver `.env.example`).

## Limitaciones de la demo

- Los cobros son simulados; no se procesan pagos reales.
- El stock se comparte en tiempo real entre TPV y dispositivos mediante Realtime Database. Para completar una venta, el TPV necesita confirmar la transacción de stock con Firebase; sin conexión o permisos, la venta no se registra.
- Las ventas y los tickets se guardan localmente en IndexedDB; esta migración comparte únicamente el inventario.
- El acceso de demostración crea una sesión anónima para autorizar el inventario compartido, pero no es autenticación de producción ni asigna identidades fiables al personal. No uses datos personales ni información real de clientes.
- Para un uso real se necesita configurar autenticación, persistencia compartida y pagos seguros en un backend.

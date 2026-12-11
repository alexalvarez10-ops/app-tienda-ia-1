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
- **Realtime Database** (`src/lib/firebase/inventory.ts`) para sincronizar inventario, guardar ventas TPV y registrar movimientos. El descuento de varias variantes se valida con una transacción atómica en el plan Spark; `VITE_FIREBASE_DATABASE_URL` puede sobreescribirse si cambia la URL.
- **Cloud Firestore** (`src/lib/firebase/firestore.ts`) para productos, categorías, configuración, promociones, usuarios y otros datos no relacionados con el inventario. La sincronización del stock no depende de que Firestore esté creado.
- **Firebase Authentication** (`src/store/authStore.ts`) para iniciar sesión con email y contraseña. El acceso demo usa sesiones anónimas para que las reglas seguras de inventario también funcionen durante las pruebas.

Las reglas de Realtime Database están en `database.rules.json`; el acceso público está denegado y las rutas de TPV requieren autenticación. Para probar el acceso demo, activa el proveedor **Anónimo** en Firebase Authentication; para producción, activa Email/Password y usa cuentas reales. Si usas otra instancia, define `VITE_FIREBASE_DATABASE_URL` en `.env.local` y en Vercel (ver `.env.example`).

## Limitaciones de la demo

- Los cobros son simulados; no se procesan pagos reales.
- El stock se comparte en tiempo real entre TPV y dispositivos mediante Realtime Database. Cada venta TPV registra también su cabecera, líneas y movimientos de salida en Firebase; los tickets y pedidos web siguen guardándose localmente.
- En Spark, el descuento de inventario y el guardado de venta/movimientos son dos pasos: el descuento es atómico entre ventas concurrentes y los registros históricos se escriben juntos. Si falla el segundo paso, la aplicación intenta restaurar el stock; una interrupción de red puede requerir revisar el estado remoto antes de reintentar. Una garantía servidor-a-servidor requiere Cloud Functions y el plan Blaze.
- El acceso de demostración crea una sesión anónima para autorizar el inventario compartido, pero no es autenticación de producción ni asigna identidades fiables al personal. No uses datos personales ni información real de clientes.
- Para un uso real se necesita configurar autenticación, persistencia compartida y pagos seguros en un backend.

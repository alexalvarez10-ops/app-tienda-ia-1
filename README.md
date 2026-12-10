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
- **Cloud Firestore** (`src/lib/firebase/firestore.ts`) para sincronizar productos, categorías, inventario, ventas TPV, tickets, pedidos online, configuración, promociones y usuarios (con caché offline en IndexedDB/localStorage). Hay que crear la base de datos de Firestore en el proyecto configurado antes de usar la sincronización.
- **Firebase Authentication** (`src/store/authStore.ts`) para iniciar sesión con email y contraseña.

Opcionalmente puedes sobreescribir la configuración mediante variables `VITE_FIREBASE_*` en `.env.local` o en Vercel (ver `.env.example`).

## Limitaciones de la demo

- Los cobros son simulados; no se procesan pagos reales.
- El stock se comparte en tiempo real entre TPV y dispositivos mediante Cloud Firestore. Para completar una venta, el TPV necesita confirmar la transacción con Firebase; sin conexión o permisos de Firestore, la venta no se registra.
- Las ventas y los tickets también se guardan en el navegador (IndexedDB) como caché local, además de Firestore.
- El acceso de demostración permite entrar en el panel sin una autenticación de producción. No uses datos personales ni información real de clientes.
- Para un uso real se necesita configurar autenticación, persistencia compartida y pagos seguros en un backend.

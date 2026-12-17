# Tienda IA — TPV y tienda online

Aplicación React/Vite para tienda online, TPV y administración. Firebase es el almacenamiento persistente; IndexedDB y la caché local de Firestore se usan para continuidad sin conexión, no como sustitutos de los registros confirmados en el servidor.

## Desarrollo local

Requisitos: Node.js 20 o superior y npm.

```bash
npm install
npm run dev
```

Para compilar la aplicación web:

```bash
npm run build
```

Las rutas `/` y `/tpv` requieren un usuario activo de personal; `/tienda` es pública; `/admin` requiere un administrador activo.

## Servicios y datos

- **Authentication:** acceso de administradores y personal con correo y contraseña. El checkout web usa identidad anónima para pedidos de invitado.
- **Cloud Firestore:** productos, categorías, perfiles, configuración, promociones, clientes, ventas, tickets, pedidos, inventario, movimientos, devoluciones, gastos y registros de actividad.
- **Cloud Storage:** imágenes de producto y logotipo del negocio.
- **Cloud Functions:** procesamiento idempotente de ventas y pedidos, validación de precios/promociones/stock, ajustes, devoluciones, importación heredada y administración de cuentas de personal.
- **Realtime Database heredada:** acceso de cliente denegado. La función de migración solo la lee si existe una instancia con los datos anteriores.

El stock se consulta por el personal autorizado. Los cambios de inventario se registran en el servidor con su historial; las ventas y pedidos se crean primero como pendientes y se confirman al completar su procesamiento en una transacción de Firestore. Los ajustes sin conexión se encolan en la caché persistente del navegador y quedan pendientes hasta reconectar.

## Configuración de Firebase

La configuración del cliente tiene valores predeterminados en `src/lib/firebase/client.ts` y apunta a la base existente `tpvdatos` del proyecto `tpvtienda-98584` (ubicación `nam5`, EE. UU.). Para usar otro proyecto/base, copia `.env.example` a `.env.local` y define sus credenciales públicas `VITE_FIREBASE_*`, incluyendo `VITE_FIREBASE_DATABASE_ID`. Configura también las variables del mismo proyecto en el entorno de despliegue. No incluyas credenciales de cuentas de servicio en variables `VITE_*`.

En Firebase Console:

1. Habilita **Email/Password** y **Anonymous** en Authentication. Anonymous se usa únicamente para el checkout invitado.
2. Usa la base Firestore `tpvdatos` existente; `firebase.json` dirige reglas e índices a ese ID. No crees `(default)` sin cambiar también la configuración de cliente y Functions. Configura Storage.
3. Las Cloud Functions requieren el plan **Blaze** y facturación habilitada. Usa Node.js 20 para Functions.
4. Crea la primera cuenta de administrador en Authentication. Copia su UID y crea manualmente `users/{UID}` en Firestore con `id`, `email`, `name`, `role: "admin"`, `active: true` y `createdAt` (ISO 8601). Este paso de bootstrap se hace desde una consola administrativa confiable; no hay una función pública para elevar privilegios.
5. Despliega las reglas, índices, Storage y Functions desde la raíz del proyecto:

   ```bash
   firebase deploy --only firestore,storage,functions,database
   ```

6. Inicia sesión con el administrador. Desde **Administración → Personal** se pueden crear cuentas de empleado y activarlas/desactivarlas. Las contraseñas iniciales se envían a Authentication mediante una callable Function y no se guardan en Firestore.

Las reglas de Firestore y Storage y los índices están versionados en `firestore.rules`, `storage.rules` y `firestore.indexes.json`. Revisa las variables de región (`VITE_FIREBASE_FUNCTIONS_REGION`) y el `databaseURL` heredado si el proyecto difiere del predeterminado.

## Migración heredada

**Administración → Ajustes → Migrar datos a Firebase** importa documentos locales y, si está disponible, los datos de Realtime Database. La migración conserva IDs, evita duplicados, comprueba los documentos importados, separa los precios de compra de los documentos públicos de producto y no elimina los datos de origen. Los perfiles heredados se importan desactivados como clientes: vincula y habilita las cuentas de personal desde un procedimiento administrativo confiable. Conserva una copia de seguridad antes de migrar y comprueba el informe antes del despliegue.

## Limitaciones conocidas

- Los métodos de pago son demostrativos: no se integra un proveedor de pagos ni se cobran tarjetas reales.
- Los pedidos de invitado se vinculan a una identidad anónima; no existe todavía un flujo de cuenta de cliente para consultar pedidos, sincronizar carrito o favoritos entre dispositivos.
- Los gastos se registran en Firestore y el informe estima el beneficio mensual con el coste de compra actual de los productos. No reconstruye cambios históricos de coste ni incluye comisiones/impuestos.
- No se ha desplegado ni probado contra un proyecto Firebase real o Firebase Emulator Suite en este cambio. Verifica permisos, funciones, índices, persistencia sin conexión y migración en un proyecto de prueba antes de producción.

## Despliegue de la web

La salida de producción es `dist`. En Vercel selecciona el preset Vite y define allí las variables `VITE_FIREBASE_*` del proyecto.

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

Supabase es opcional. Para conectarlo, configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en los ajustes del proyecto de Vercel. No uses claves de servicio en variables `VITE_`.

## Limitaciones de la demo

- Los cobros son simulados; no se procesan pagos reales.
- Los datos del TPV, las ventas y el inventario se guardan en el navegador (IndexedDB/localStorage), no se sincronizan entre dispositivos.
- El acceso de demostración permite entrar en el panel sin una autenticación de producción. No uses datos personales ni información real de clientes.
- Para un uso real se necesita configurar autenticación, persistencia compartida y pagos seguros en un backend.

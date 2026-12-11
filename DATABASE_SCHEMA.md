# Esquema de datos del TPV

Base de datos: **Firebase Realtime Database**. Los identificadores son claves estables (Firebase push IDs cuando proceda); las fechas usan ISO 8601 UTC.

## Estructura

```text
categories/{categoryId}
  name, createdAt

suppliers/{supplierId}
  name, phone?, email?, createdAt

products/{productId}
  name, sku, barcode?, purchasePrice, salePrice
  categoryId, supplierId, createdAt, updatedAt

inventory/{productId}
  productId, variantId?, sku, stock, minStock, lastUpdated

sales/{saleId}
  date, total, paymentMethod, status
  items/{itemId}
    productId, productName, sku, quantity, unitPrice, subtotal

inventoryMovements/{movementId}
  productId, saleId?, orderId?, type, quantity, date, note?
```

`inventory/{productId}` es el estado actual del stock asociado al producto. Separarlo permite escuchar cambios de inventario sin descargar el catálogo completo. Las líneas de venta guardan una copia del nombre, SKU y precio cobrado para que el ticket conserve sus datos aunque el producto cambie después. `type` acepta `in`, `out` o `adjustment`; `quantity` siempre es positiva.

## Ejemplo de registros

```json
{
  "categories": {
    "cat-1": { "name": "Bebidas", "createdAt": "2026-12-11T10:00:00Z" }
  },
  "suppliers": {
    "sup-1": { "name": "Proveedor Uno", "phone": "", "email": "", "createdAt": "2026-12-11T10:00:00Z" }
  },
  "products": {
    "prod-1": {
      "name": "Agua 500 ml",
      "sku": "AGUA-500",
      "barcode": "8400000000012",
      "purchasePrice": 0.25,
      "salePrice": 0.8,
      "categoryId": "cat-1",
      "supplierId": "sup-1",
      "createdAt": "2026-12-11T10:00:00Z",
      "updatedAt": "2026-12-11T10:00:00Z"
    }
  },
  "inventory": {
    "prod-1": {
      "productId": "prod-1",
      "sku": "AGUA-500",
      "stock": 20,
      "minStock": 5,
      "lastUpdated": "2026-12-11T10:00:00Z"
    }
  },
  "sales": {
    "sale-1": {
      "date": "2026-12-11T10:05:00Z",
      "total": 1.6,
      "paymentMethod": "cash",
      "status": "completed",
      "items": {
        "item-1": {
          "productId": "prod-1",
          "productName": "Agua 500 ml",
          "sku": "AGUA-500",
          "quantity": 2,
          "unitPrice": 0.8,
          "subtotal": 1.6
        }
      }
    }
  },
  "inventoryMovements": {
    "movement-1": {
      "productId": "prod-1",
      "saleId": "sale-1",
      "type": "out",
      "quantity": 2,
      "date": "2026-12-11T10:05:00Z",
      "note": "Venta"
    }
  }
}
```

`database.rules.json` protege las rutas para usuarios autenticados y valida los campos básicos. Las reglas de Realtime Database no pueden asegurar referencias entre rutas, unicidad de SKU ni que el total de una venta coincida con sus líneas. El cliente valida que las líneas coincidan con el descuento; la garantía de esas reglas frente a clientes no confiables requiere una función de servidor.

## Actualización del stock

En el plan Spark, el cliente valida y descuenta las existencias con una transacción de Realtime Database sobre `inventory`; si cualquier producto quedaría por debajo de cero, cancela toda la transacción. Después guarda la cabecera y líneas de venta junto con los movimientos `out` en una única actualización multipath. Si falla el guardado, intenta restaurar el stock y muestra un error explícito; si no puede verificar o restaurar el estado remoto, indica que hay que revisar Firebase antes de reintentar. Los clientes suscritos a `inventory` reciben el nuevo stock en tiempo real.

La deducción de stock es atómica frente a ventas concurrentes, pero Realtime Database no permite que una transacción abarque a la vez las rutas separadas `inventory`, `sales` y `inventoryMovements`. Por tanto, este flujo gratuito no ofrece atomicidad total entre el stock y los registros históricos; una función de servidor requiere el plan Blaze. Las reglas tampoco garantizan referencias válidas ni la unicidad del SKU.

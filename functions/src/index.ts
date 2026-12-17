import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, type DocumentData } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

initializeApp();

const REGION = 'europe-west1';
const FIRESTORE_DATABASE_ID = 'tpvdatos';
const db = getFirestore(FIRESTORE_DATABASE_ID);

class OperationValidationError extends Error {}

interface SaleLine {
  productId: string;
  variantId: string;
  name: string;
  price: number;
  quantity: number;
  size: string;
  color: string;
}

interface OrderLine {
  productId: string;
  variantId: string;
  name: string;
  image: string;
  price: number;
  quantity: number;
  size: string;
  color: string;
}

interface PreparedLine {
  productId: string;
  variantId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  fallbackStock: number;
  size: string;
  color: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function amount(value: number): number {
  return Number(value.toFixed(2));
}

async function getDiscount(
  transaction: FirebaseFirestore.Transaction,
  rawCode: unknown,
  gross: number
): Promise<number> {
  if (typeof rawCode !== 'string' || rawCode.length === 0) return 0;
  const promotions = await transaction.get(
    db.collection('promotions')
      .where('code', '==', rawCode.toUpperCase())
      .where('active', '==', true)
      .limit(2)
  );
  if (promotions.size !== 1) {
    throw new OperationValidationError('El código de descuento no existe o no es único.');
  }
  const promotion = promotions.docs[0].data();
  if (
    typeof promotion.amount !== 'number' ||
    promotion.amount <= 0 ||
    !['percentage', 'fixed'].includes(String(promotion.type))
  ) {
    throw new OperationValidationError('La promoción tiene una configuración no válida.');
  }
  const today = new Date().toISOString().slice(0, 10);
  if (typeof promotion.expiry === 'string' && promotion.expiry < today) {
    throw new OperationValidationError('El código de descuento ha caducado.');
  }
  if (gross < Number(promotion.minPurchase ?? 0)) {
    throw new OperationValidationError('No se alcanza el importe mínimo de la promoción.');
  }
  return promotion.type === 'percentage'
    ? amount((gross * Math.min(promotion.amount, 100)) / 100)
    : amount(Math.min(gross, promotion.amount));
}

async function prepareLines(
  transaction: FirebaseFirestore.Transaction,
  rawItems: unknown
): Promise<PreparedLine[]> {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 100) {
    throw new OperationValidationError('La operación debe incluir entre 1 y 100 líneas.');
  }

  const items = rawItems.filter(isRecord) as unknown as (SaleLine | OrderLine)[];
  if (items.length !== rawItems.length) {
    throw new OperationValidationError('Hay líneas de producto no válidas.');
  }

  const productIds = [...new Set(items.map((item) => item.productId))];
  const productRefs = productIds.map((id) => db.collection('products').doc(id));
  const productSnaps = await Promise.all(productRefs.map((ref) => transaction.get(ref)));
  const products = new Map(
    productSnaps.map((snapshot) => [snapshot.id, snapshot.data() ?? {}])
  );
  const lines: PreparedLine[] = [];

  for (const item of items) {
    if (
      typeof item.productId !== 'string' ||
      typeof item.variantId !== 'string' ||
      !Number.isInteger(item.quantity) ||
      item.quantity <= 0 ||
      !Number.isFinite(item.price) ||
      item.price < 0
    ) {
      throw new OperationValidationError('Una línea de producto contiene datos no válidos.');
    }

    const product = products.get(item.productId);
    if (!product) {
      throw new OperationValidationError(`No existe el producto ${item.productId}.`);
    }
    const variants = Array.isArray(product.variants) ? product.variants : [];
    const variant = variants.find(
      (candidate: unknown) =>
        isRecord(candidate) && candidate.id === item.variantId
    );
    if (!isRecord(variant)) {
      throw new OperationValidationError(`No existe la variante ${item.variantId}.`);
    }

    const storedPrice =
      product.onSale === true && typeof product.salePrice === 'number'
        ? product.salePrice
        : product.price;
    if (typeof storedPrice !== 'number' || amount(item.price) !== amount(storedPrice)) {
      throw new OperationValidationError(
        `El precio del producto ${product.name ?? item.productId} ha cambiado.`
      );
    }

    if (typeof variant.stock !== 'number' || variant.stock < 0) {
      throw new OperationValidationError(`El stock del producto ${item.productId} no es válido.`);
    }
    lines.push({
      productId: item.productId,
      variantId: item.variantId,
      sku: typeof variant.sku === 'string' ? variant.sku : item.variantId,
      name: typeof product.name === 'string' ? product.name : item.name,
      quantity: item.quantity,
      unitPrice: storedPrice,
      fallbackStock: variant.stock,
      size: typeof variant.size === 'string' ? variant.size : item.size,
      color: typeof variant.color === 'string' ? variant.color : item.color,
    });
  }

  return lines;
}

async function decrementInventory(
  transaction: FirebaseFirestore.Transaction,
  lines: PreparedLine[],
  operationId: string,
  operationType: 'sale' | 'order',
  now: string
): Promise<void> {
  const quantities = new Map<string, number>();
  for (const line of lines) {
    quantities.set(
      line.variantId,
      (quantities.get(line.variantId) ?? 0) + line.quantity
    );
  }

  const inventoryRefs = [...quantities.keys()].map((id) =>
    db.collection('inventory').doc(id)
  );
  const inventorySnaps = await Promise.all(
    inventoryRefs.map((ref) => transaction.get(ref))
  );

  inventorySnaps.forEach((snapshot, index) => {
    const variantId = snapshot.id;
    const requested = quantities.get(variantId) ?? 0;
    const current = snapshot.data();
    const line = lines.find((candidate) => candidate.variantId === variantId);
    const stock = typeof current?.stock === 'number'
      ? current.stock
      : line?.fallbackStock;
    if (typeof stock !== 'number' || stock < requested) {
      throw new OperationValidationError(
        `Stock insuficiente para la variante ${variantId}.`
      );
    }
    transaction.set(
      snapshot.ref,
      {
        productId: line?.productId,
        variantId,
        sku: line?.sku ?? current?.sku ?? variantId,
        stock: stock - requested,
        minStock: typeof current?.minStock === 'number' ? current.minStock : 5,
        location: current?.location ?? 'Tienda Principal',
        lastUpdated: now,
      },
      { merge: true }
    );

    const movementRef = db.collection('inventory_movements').doc(
      `${operationType}_${operationId}_${index}`
    );
    transaction.create(movementRef, {
      productId: line?.productId,
      variantId,
      sku: line?.sku ?? current?.sku ?? variantId,
      type: 'out',
      quantity: requested,
      date: now,
      note: operationType === 'sale' ? 'Venta TPV' : 'Pedido online',
      ...(operationType === 'sale'
        ? { saleId: operationId }
        : { orderId: operationId }),
    });
  });
}

function assertRole(
  profile: DocumentData | undefined,
  allowed: string[]
): void {
  if (!profile || profile.active !== true || !allowed.includes(profile.role)) {
    throw new OperationValidationError(
      'La cuenta no tiene permisos para registrar esta operación.'
    );
  }
}

function legacyRealtimeDocuments(collectionName: string, value: unknown): DocumentData[] {
  if (!isRecord(value)) return [];
  return Object.entries(value).flatMap(([id, raw]) => {
    if (!isRecord(raw)) return [];
    if (collectionName === 'product_costs') {
      return typeof raw.purchasePrice === 'number' && Number.isFinite(raw.purchasePrice)
        ? [{ id, purchasePrice: raw.purchasePrice }]
        : [];
    }
    if (
      (collectionName === 'products' && /^prod-0(?:0[1-9]|1\d|2[0-2])$/.test(id)) ||
      (collectionName === 'categories' && /^cat-[1-5]$/.test(id)) ||
      (collectionName === 'sales' && /^SALE-100[1-6]$/.test(id))
    ) {
      return [];
    }
    if (collectionName === 'sales') {
      const rawItems = raw.items;
      const items = isRecord(rawItems)
        ? Object.entries(rawItems).map(([itemId, item]) => ({
            id: itemId,
            ...(isRecord(item) ? item : {}),
            name: isRecord(item) ? item.productName ?? item.name ?? '' : '',
            price: isRecord(item) ? item.unitPrice ?? item.price ?? 0 : 0,
          }))
        : [];
      return [{
        ...raw,
        id,
        items,
        createdAt: raw.createdAt ?? raw.date ?? new Date().toISOString(),
        subtotal: raw.subtotal ?? 0,
        tax: raw.tax ?? 0,
        discount: raw.discount ?? 0,
        status: raw.status === 'completed' ? raw.status : 'completed',
      }];
    }
    if (collectionName === 'inventory') {
      return [{
        ...raw,
        id,
        variantId: raw.variantId ?? id,
        lastUpdated: raw.lastUpdated ?? new Date().toISOString(),
      }];
    }
    if (collectionName === 'products') {
      const { purchasePrice: _purchasePrice, ...publicProduct } = raw;
      return [{ ...publicProduct, id }];
    }
    return [{ ...raw, id }];
  });
}

async function assertActiveAdmin(uid: string): Promise<void> {
  const profile = await db.collection('users').doc(uid).get();
  if (profile.data()?.active !== true || profile.data()?.role !== 'admin') {
    throw new HttpsError('permission-denied', 'Se requiere una cuenta de administrador activa.');
  }
}

export const migrateProductCosts = onCall({ region: REGION }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Se requiere una sesión activa.');
  }
  await assertActiveAdmin(request.auth.uid);

  const products = await db.collection('products').get();
  let moved = 0;
  let alreadyPresent = 0;
  for (let offset = 0; offset < products.docs.length; offset += 200) {
    const chunk = products.docs.slice(offset, offset + 200);
    const costRefs = chunk.map((product) =>
      db.collection('product_costs').doc(product.id)
    );
    const existingCosts = await db.getAll(...costRefs);
    const batch = db.batch();
    chunk.forEach((product, index) => {
      const purchasePrice = product.data().purchasePrice;
      if (typeof purchasePrice !== 'number' || !Number.isFinite(purchasePrice)) return;
      const currentCost = existingCosts[index].data()?.purchasePrice;
      if (typeof currentCost === 'number' && Number.isFinite(currentCost)) {
        alreadyPresent += 1;
      } else {
        batch.set(costRefs[index], { purchasePrice }, { merge: true });
        moved += 1;
      }
      batch.update(product.ref, { purchasePrice: FieldValue.delete() });
    });
    await batch.commit();
  }

  const verified = await db.collection('products').get();
  if (verified.docs.some((product) => 'purchasePrice' in product.data())) {
    throw new HttpsError('internal', 'No se pudieron retirar todos los costes del catálogo público.');
  }
  return { moved, alreadyPresent, verified: verified.size };
});

export const createStaffAccount = onCall({ region: REGION }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Se requiere una sesión activa.');
  }
  await assertActiveAdmin(request.auth.uid);

  const { email, name, password } = request.data ?? {};
  if (
    typeof email !== 'string' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof name !== 'string' ||
    name.trim().length < 2 ||
    typeof password !== 'string' ||
    password.length < 12
  ) {
    throw new HttpsError(
      'invalid-argument',
      'Indica nombre, correo válido y una contraseña de al menos 12 caracteres.'
    );
  }

  const auth = getAuth();
  let createdUser;
  try {
    createdUser = await auth.createUser({
      email: email.trim().toLowerCase(),
      password,
      displayName: name.trim(),
    });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'auth/email-already-exists') {
      throw new HttpsError('already-exists', 'Ya existe una cuenta con ese correo.');
    }
    throw error;
  }

  const now = new Date().toISOString();
  try {
    await db.collection('users').doc(createdUser.uid).create({
      id: createdUser.uid,
      email: createdUser.email,
      name: createdUser.displayName,
      role: 'staff',
      active: true,
      createdAt: now,
    });
  } catch (error) {
    await auth.deleteUser(createdUser.uid);
    throw error;
  }

  return {
    id: createdUser.uid,
    email: createdUser.email,
    name: createdUser.displayName,
    role: 'staff',
    active: true,
    createdAt: now,
  };
});

export const setStaffAccountActive = onCall({ region: REGION }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Se requiere una sesión activa.');
  }
  await assertActiveAdmin(request.auth.uid);

  const { userId, active } = request.data ?? {};
  if (typeof userId !== 'string' || typeof active !== 'boolean') {
    throw new HttpsError('invalid-argument', 'La solicitud de estado no es válida.');
  }
  if (userId === request.auth.uid) {
    throw new HttpsError('failed-precondition', 'No puedes cambiar el estado de tu propia cuenta.');
  }

  const userRef = db.collection('users').doc(userId);
  const userSnapshot = await userRef.get();
  if (!userSnapshot.exists || userSnapshot.data()?.role !== 'staff') {
    throw new HttpsError('not-found', 'No se encontró una cuenta de empleado.');
  }

  const auth = getAuth();
  const previousActive = userSnapshot.data()?.active === true;
  await userRef.update({ active, updatedAt: new Date().toISOString() });
  try {
    await auth.updateUser(userId, { disabled: !active });
  } catch (error) {
    await userRef.update({ active: previousActive, updatedAt: new Date().toISOString() });
    throw error;
  }
  return { userId, active };
});

export const importLegacyDocuments = onCall({ region: REGION }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Se requiere una sesión activa.');
  }
  await assertActiveAdmin(request.auth.uid);

  const allowedCollections = new Set([
    'products',
    'product_costs',
    'categories',
    'inventory',
    'sales',
    'tickets',
    'orders',
    'customers',
    'promotions',
    'config',
    'inventory_movements',
    'users',
  ]);
  const collectionName = request.data?.collection;
  const records = request.data?.records;
  if (
    typeof collectionName !== 'string' ||
    !allowedCollections.has(collectionName) ||
    !Array.isArray(records) ||
    records.length > 200
  ) {
    throw new HttpsError('invalid-argument', 'El lote de migración no es válido.');
  }

  const parsed = records.filter(
    (record: unknown): record is Record<string, unknown> =>
      isRecord(record) && typeof record.id === 'string' && record.id.length > 0
  );
  if (parsed.length !== records.length) {
    throw new HttpsError('invalid-argument', 'Hay registros sin identificador válido.');
  }

  let inserted = 0;
  let existing = 0;
  for (let offset = 0; offset < parsed.length; offset += 400) {
    const chunk = parsed.slice(offset, offset + 400);
    const references = chunk.map((record) =>
      db.collection(collectionName).doc(String(record.id))
    );
    const snapshots = await db.getAll(...references);
    const batch = db.batch();
    snapshots.forEach((snapshot, index) => {
      if (snapshot.exists) {
        existing += 1;
        return;
      }
      const documentData =
        collectionName === 'users'
          ? {
              ...chunk[index],
              role: 'customer',
              active: false,
              legacyRole: chunk[index].role ?? null,
            }
          : chunk[index];
      batch.create(references[index], documentData);
      inserted += 1;
    });
    await batch.commit();
    const verified = await db.getAll(...references);
    if (verified.some((snapshot) => !snapshot.exists)) {
      throw new HttpsError('internal', 'No se pudo verificar el lote migrado.');
    }
  }

  return { collection: collectionName, inserted, existing, verified: parsed.length };
});

export const migrateLegacyRealtimeData = onCall({ region: REGION }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Se requiere una sesión activa.');
  }
  await assertActiveAdmin(request.auth.uid);

  const markerRef = db.collection('settings').doc('migration_realtime_v1');
  const marker = await markerRef.get();
  if (marker.data()?.status === 'completed') {
    return marker.data();
  }

  const legacyDb = getDatabase();
  const paths = [
    { source: 'products', target: 'products' },
    { source: 'products', target: 'product_costs' },
    { source: 'categories', target: 'categories' },
    { source: 'inventory', target: 'inventory' },
    { source: 'sales', target: 'sales' },
    { source: 'inventoryMovements', target: 'inventory_movements' },
  ];
  const summary: Record<string, { imported: number; alreadyPresent: number }> = {};

  for (const path of paths) {
    const legacySnapshot = await legacyDb.ref(path.source).get();
    const records = legacyRealtimeDocuments(
      path.target === 'product_costs' ? 'product_costs' : path.source,
      legacySnapshot.val()
    );
    let imported = 0;
    let alreadyPresent = 0;
    for (let offset = 0; offset < records.length; offset += 400) {
      const chunk = records.slice(offset, offset + 400);
      const references = chunk.map((record) =>
        db.collection(path.target).doc(String(record.id))
      );
      const snapshots = await db.getAll(...references);
      const batch = db.batch();
      snapshots.forEach((existingSnapshot, index) => {
        if (existingSnapshot.exists) {
          alreadyPresent += 1;
          return;
        }
        batch.create(references[index], chunk[index]);
        imported += 1;
      });
      await batch.commit();
      const verified = await db.getAll(...references);
      if (verified.some((snapshot) => !snapshot.exists)) {
        throw new HttpsError(
          'internal',
          `No se pudo verificar la migración de ${path.source}.`
        );
      }
    }
    summary[path.source] = { imported, alreadyPresent };
  }

  const result = {
    status: 'completed',
    summary,
    completedAt: new Date().toISOString(),
    completedBy: request.auth.uid,
  };
  await markerRef.set(result);
  return result;
});

export const processPendingSale = onDocumentCreated(
  {
    document: 'sales/{saleId}',
    database: FIRESTORE_DATABASE_ID,
    region: REGION,
    retry: true,
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;
    const saleRef = snapshot.ref;
    const saleId = event.params.saleId;
    const sale = snapshot.data();
    if (sale.status !== 'pending') return;

    try {
      await db.runTransaction(async (transaction) => {
        const freshSaleSnapshot = await transaction.get(saleRef);
        const freshSale = freshSaleSnapshot.data();
        if (!freshSale || freshSale.status !== 'pending') return;

        const userRef = db.collection('users').doc(String(freshSale.staffId ?? ''));
        const userSnapshot = await transaction.get(userRef);
        assertRole(userSnapshot.data(), ['admin', 'staff']);

        const lines = await prepareLines(transaction, freshSale.items);
        const gross = amount(
          lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
        );
        const discount = await getDiscount(
          transaction,
          freshSale.discountCode,
          gross
        );
        if (
          typeof freshSale.discount === 'number' &&
          amount(freshSale.discount) !== discount
        ) {
          throw new OperationValidationError('El descuento de la venta no es válido.');
        }

        const configSnapshot = await transaction.get(
          db.collection('config').doc('store')
        );
        const taxRate = configSnapshot.data()?.taxRate;
        const rate = typeof taxRate === 'number' ? taxRate : 0.21;
        const total = amount(Math.max(0, gross - discount));
        const subtotal = amount(total / (1 + rate));
        const tax = amount(total - subtotal);
        if (
          amount(freshSale.total) !== total ||
          amount(freshSale.subtotal) !== subtotal ||
          amount(freshSale.tax) !== tax
        ) {
          throw new OperationValidationError(
            'Los importes de la venta no coinciden con los precios vigentes.'
          );
        }

        const now = new Date().toISOString();
        await decrementInventory(transaction, lines, saleId, 'sale', now);
        transaction.update(saleRef, {
          items: lines.map((line) => ({
            productId: line.productId,
            variantId: line.variantId,
            name: line.name,
            price: line.unitPrice,
            quantity: line.quantity,
            size: line.size,
            color: line.color,
            sku: line.sku,
          })),
          subtotal,
          tax,
          discount,
          total,
          status: 'completed',
          processedAt: now,
          updatedAt: now,
        });

        const config = configSnapshot.data() ?? {};
        const ticketId = String(freshSale.ticketId ?? `TPV-${saleId}`);
        const ticketRef = db.collection('tickets').doc(ticketId);
        transaction.set(ticketRef, {
          id: ticketId,
          saleId,
          lines: lines.map((line) => ({
            description: `${line.name} (${line.size} / ${line.color})`,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            total: amount(line.unitPrice * line.quantity),
          })),
          subtotal,
          tax,
          total,
          paymentMethod: freshSale.paymentMethod,
          cashGiven: freshSale.cashGiven,
          changeGiven: freshSale.changeGiven,
          staffName: userSnapshot.data()?.name ?? '',
          storeName: config.storeName ?? '',
          storeAddress: config.storeAddress ?? '',
          createdAt: freshSale.createdAt,
          printed: false,
        });

        const logRef = db.collection('activity_logs').doc(`sale_${saleId}`);
        transaction.create(logRef, {
          id: `sale_${saleId}`,
          userId: freshSale.staffId,
          action: 'sale.completed',
          entityId: saleId,
          createdAt: now,
        });
      });
    } catch (error) {
      if (!(error instanceof OperationValidationError)) throw error;
      const message = error instanceof Error ? error.message : 'Error desconocido';
      console.error(`Could not process sale ${saleId}:`, error);
      await db.runTransaction(async (transaction) => {
        const latest = await transaction.get(saleRef);
        if (latest.data()?.status === 'pending') {
          transaction.update(saleRef, {
            status: 'rejected',
            errorMessage: message,
            updatedAt: new Date().toISOString(),
          });
        }
      });
    }
  }
);

export const processPendingOrder = onDocumentCreated(
  {
    document: 'orders/{orderId}',
    database: FIRESTORE_DATABASE_ID,
    region: REGION,
    retry: true,
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;
    const orderRef = snapshot.ref;
    const orderId = event.params.orderId;
    const order = snapshot.data();
    if (order.status !== 'pending') return;

    try {
      await db.runTransaction(async (transaction) => {
        const freshSnapshot = await transaction.get(orderRef);
        const freshOrder = freshSnapshot.data();
        if (!freshOrder || freshOrder.status !== 'pending') return;
        const lines = await prepareLines(transaction, freshOrder.items);
        const gross = amount(
          lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
        );
        const discount = await getDiscount(
          transaction,
          freshOrder.discountCode,
          gross
        );
        const expectedShipping = gross >= 50 ? 0 : 4.99;
        const shippingCost = amount(Number(freshOrder.shippingCost ?? 0));
        const total = amount(gross - discount + expectedShipping);
        const expectedTax = amount(total - total / 1.21);
        if (
          amount(Number(freshOrder.subtotal)) !== gross ||
          amount(Number(freshOrder.discount ?? 0)) !== discount ||
          shippingCost !== expectedShipping ||
          amount(Number(freshOrder.total)) !== total ||
          amount(Number(freshOrder.tax)) !== expectedTax
        ) {
          throw new OperationValidationError(
            'Los importes del pedido no coinciden con los precios vigentes.'
          );
        }
        const customerId = String(freshOrder.customerId ?? '');
        if (!customerId) {
          throw new OperationValidationError('El pedido no tiene un cliente asociado.');
        }
        const customerRef = db.collection('customers').doc(customerId);
        const customerSnapshot = await transaction.get(customerRef);
        const now = new Date().toISOString();
        await decrementInventory(transaction, lines, orderId, 'order', now);
        transaction.update(orderRef, {
          items: lines.map((line) => ({
            ...line,
            image:
              (freshOrder.items as OrderLine[]).find(
                (item) => item.variantId === line.variantId
              )?.image ?? '',
          })),
          status: 'confirmed',
          subtotal: gross,
          discount,
          shippingCost,
          total,
          tax: expectedTax,
          processedAt: now,
          updatedAt: now,
        });

        const address = freshOrder.shippingAddress ?? {};
        transaction.set(
          customerRef,
          {
            id: customerId,
            name: address.fullName ?? '',
            email: freshOrder.customerEmail ?? '',
            phone: address.phone ?? '',
            address,
            createdAt: customerSnapshot.data()?.createdAt ?? now,
            updatedAt: now,
            lastPurchaseAt: now,
            purchaseCount: (customerSnapshot.data()?.purchaseCount ?? 0) + 1,
          },
          { merge: true }
        );
      });
    } catch (error) {
      if (!(error instanceof OperationValidationError)) throw error;
      const message = error instanceof Error ? error.message : 'Error desconocido';
      console.error(`Could not process order ${orderId}:`, error);
      await db.runTransaction(async (transaction) => {
        const latest = await transaction.get(orderRef);
        if (latest.data()?.status === 'pending') {
          transaction.update(orderRef, {
            status: 'cancelled',
            processingError: message,
            updatedAt: new Date().toISOString(),
          });
        }
      });
    }
  }
);

export const processInventoryAdjustment = onDocumentCreated(
  {
    document: 'inventory_adjustments/{adjustmentId}',
    database: FIRESTORE_DATABASE_ID,
    region: REGION,
    retry: true,
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;
    const adjustmentRef = snapshot.ref;
    const adjustment = snapshot.data();
    if (adjustment.status !== 'pending') return;

    await db.runTransaction(async (transaction) => {
      const currentAdjustment = await transaction.get(adjustmentRef);
      if (currentAdjustment.data()?.status !== 'pending') return;

      const data = currentAdjustment.data()!;
      const profileRef = db.collection('users').doc(String(data.userId ?? ''));
      const profileSnapshot = await transaction.get(profileRef);
      assertRole(profileSnapshot.data(), ['admin']);

      const inventoryRef = db.collection('inventory').doc(String(data.variantId ?? ''));
      const inventorySnapshot = await transaction.get(inventoryRef);
      const current = inventorySnapshot.data();
      const nextStock = data.stock;
      if (
        !current ||
        typeof nextStock !== 'number' ||
        !Number.isInteger(nextStock) ||
        nextStock < 0
      ) {
        throw new OperationValidationError('El ajuste de inventario no es válido.');
      }

      const delta = nextStock - current.stock;
      const now = new Date().toISOString();
      transaction.update(inventoryRef, { stock: nextStock, lastUpdated: now });
      transaction.create(
        db.collection('inventory_movements').doc(String(data.idempotencyKey)),
        {
          productId: current.productId,
          variantId: data.variantId,
          sku: current.sku,
          type: delta > 0 ? 'in' : delta < 0 ? 'out' : 'adjustment',
          quantity: Math.abs(delta),
          date: now,
          note: typeof data.note === 'string' ? data.note : 'Ajuste manual',
          userId: data.userId,
          adjustmentId: currentAdjustment.id,
        }
      );
      transaction.update(adjustmentRef, {
        status: 'completed',
        previousStock: current.stock,
        updatedAt: now,
      });
      transaction.create(
        db.collection('activity_logs').doc(`inventory_${data.idempotencyKey}`),
        {
          userId: data.userId,
          action: 'inventory.adjusted',
          entityId: String(data.variantId),
          createdAt: now,
        }
      );
    }).catch(async (error: unknown) => {
      if (!(error instanceof OperationValidationError)) throw error;
      await adjustmentRef.update({
        status: 'rejected',
        errorMessage: error.message,
        updatedAt: new Date().toISOString(),
      });
    });
  }
);

export const applyReturn = onCall({ region: REGION }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Se requiere una sesión activa.');
  }
  const profile = await db.collection('users').doc(request.auth.uid).get();
  if (profile.data()?.active !== true ||
      !['admin', 'staff'].includes(String(profile.data()?.role))) {
    throw new HttpsError('permission-denied', 'No tienes permiso para registrar devoluciones.');
  }

  const saleId = request.data?.saleId;
  const lines = request.data?.items;
  const idempotencyKey = request.data?.idempotencyKey;
  if (
    typeof saleId !== 'string' ||
    typeof idempotencyKey !== 'string' ||
    !Array.isArray(lines) ||
    lines.length === 0
  ) {
    throw new HttpsError('invalid-argument', 'Los datos de la devolución no son válidos.');
  }

  const returnRef = db.collection('returns').doc(idempotencyKey);
  await db.runTransaction(async (transaction) => {
    const priorReturn = await transaction.get(returnRef);
    if (priorReturn.exists) return;

    const saleRef = db.collection('sales').doc(saleId);
    const saleSnapshot = await transaction.get(saleRef);
    const sale = saleSnapshot.data();
    if (!sale || sale.status !== 'completed') {
      throw new HttpsError('failed-precondition', 'La venta no admite devoluciones.');
    }

    const validLines = lines.filter(
      (line: unknown): line is Record<string, unknown> => isRecord(line)
    );
    if (validLines.length !== lines.length) {
      throw new HttpsError('invalid-argument', 'Hay líneas no válidas.');
    }
    const previousReturns = await transaction.get(
      db.collection('returns').where('saleId', '==', saleId)
    );
    const returnedQuantities = new Map<string, number>();
    for (const previousReturn of previousReturns.docs) {
      const previousItems = previousReturn.data().items;
      if (!Array.isArray(previousItems)) continue;
      for (const previousItem of previousItems) {
        if (!isRecord(previousItem) || typeof previousItem.variantId !== 'string') continue;
        returnedQuantities.set(
          previousItem.variantId,
          (returnedQuantities.get(previousItem.variantId) ?? 0) +
            Number(previousItem.quantity ?? 0)
        );
      }
    }

    const requestedQuantities = new Map<string, number>();
    for (const line of validLines) {
      const variantId = line.variantId;
      const quantity = line.quantity;
      if (
        typeof variantId !== 'string' ||
        !Number.isInteger(quantity) ||
        Number(quantity) <= 0
      ) {
        throw new HttpsError('invalid-argument', 'La cantidad devuelta no es válida.');
      }
      requestedQuantities.set(
        variantId,
        (requestedQuantities.get(variantId) ?? 0) + Number(quantity)
      );
    }
    const soldItems = Array.isArray(sale.items)
      ? sale.items as Record<string, unknown>[]
      : [];
    for (const [variantId, quantity] of requestedQuantities) {
      const soldQuantity = soldItems
        .filter((item) => item.variantId === variantId)
        .reduce((sum, item) => sum + Number(item.quantity ?? 0), 0);
      if (
        soldQuantity === 0 ||
        (returnedQuantities.get(variantId) ?? 0) + quantity > soldQuantity
      ) {
        throw new HttpsError('failed-precondition', 'La devolución supera las unidades vendidas.');
      }
    }

    const returnedRefs = [...requestedQuantities.keys()].map((variantId) =>
      db.collection('inventory').doc(variantId)
    );
    const inventorySnapshots = await Promise.all(
      returnedRefs.map((ref) => transaction.get(ref))
    );
    const now = new Date().toISOString();
    const returnItems: Record<string, unknown>[] = [];
    for (let index = 0; index < inventorySnapshots.length; index += 1) {
      const inventorySnapshot = inventorySnapshots[index];
      const variantId = inventorySnapshot.id;
      const quantity = requestedQuantities.get(variantId) ?? 0;
      const inventory = inventorySnapshot.data();
      if (!inventory) throw new HttpsError('not-found', 'No se encontró el artículo.');
      transaction.update(inventorySnapshot.ref, {
        stock: Number(inventory.stock ?? 0) + quantity,
        lastUpdated: now,
      });
      const movementRef = db.collection('inventory_movements').doc(
        `return_${idempotencyKey}_${index}`
      );
      transaction.create(movementRef, {
        productId: inventory.productId,
        variantId,
        sku: inventory.sku,
        type: 'in',
        quantity,
        date: now,
        note: `Devolución de ${saleId}`,
        saleId,
        returnId: idempotencyKey,
        userId: request.auth!.uid,
      });
      returnItems.push({ variantId, quantity });
    }
    transaction.create(returnRef, {
      id: idempotencyKey,
      saleId,
      userId: request.auth!.uid,
      items: returnItems,
      createdAt: now,
    });
  });
  return { ok: true, idempotencyKey };
});

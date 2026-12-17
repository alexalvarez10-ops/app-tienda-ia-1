// ============================================================
// TYPES / INTERFACES — Fashion Store
// ============================================================

export type UserRole = 'admin' | 'staff' | 'customer';

export type PaymentMethod = 'cash' | 'card' | 'bizum' | 'mixed';

export interface ProductVariant {
  id: string;
  size: string;
  color: string;
  colorHex?: string;
  stock: number;
  sku: string;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;          // PVP (IVA included)
  priceWithoutTax: number;
  categoryId: string;
  barcode?: string;
  subcategory?: string;
  images: string[];       // Unsplash URLs
  variants: ProductVariant[];
  tags: string[];
  featured: boolean;
  newArrival: boolean;
  onSale: boolean;
  salePrice?: number;
  brand?: string;
  material?: string;
  careInstructions?: string;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  parentId?: string;
  order: number;
  archivedAt?: string;
}

export interface CartItem {
  id: string;             // unique: productId + variantId
  productId: string;
  variantId: string;
  name: string;
  image: string;
  price: number;
  size: string;
  color: string;
  quantity: number;
}

export interface FavoriteItem {
  id: string;
  productId: string;
  addedAt: string;
}

export interface OrderItem {
  productId: string;
  variantId: string;
  name: string;
  image: string;
  price: number;
  size: string;
  color: string;
  quantity: number;
}

export interface Order {
  id: string;
  customerId?: string;
  customerEmail?: string;
  discountCode?: string;
  discount?: number;
  shippingCost?: number;
  items: OrderItem[];
  subtotal: number;
  tax: number;            // 21% IVA
  total: number;
  status: 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  paymentMethod: PaymentMethod;
  shippingAddress?: ShippingAddress;
  createdAt: string;
  updatedAt: string;
  notes?: string;
}

export interface ShippingAddress {
  fullName: string;
  street: string;
  city: string;
  postalCode: string;
  country: string;
  phone?: string;
}

export interface SaleItem {
  productId: string;
  variantId: string;
  name: string;
  price: number;
  quantity: number;
  size: string;
  color: string;
}

export interface Sale {
  id: string;
  items: SaleItem[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  cashGiven?: number;
  changeGiven?: number;
  staffId: string;
  createdAt: string;
  ticketId?: string;
  discountCode?: string;
  updatedAt?: string;
  processedAt?: string;
  status?: 'pending' | 'completed' | 'rejected';
  errorMessage?: string;
}

export interface Ticket {
  id: string;
  saleId: string;
  lines: TicketLine[];
  subtotal: number;
  tax: number;
  total: number;
  paymentMethod: PaymentMethod;
  cashGiven?: number;
  changeGiven?: number;
  staffName: string;
  storeName: string;
  storeAddress: string;
  createdAt: string;
  printed: boolean;
}

export interface TicketLine {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatarUrl?: string;
  createdAt: string;
  active?: boolean;
  permissions?: string[];
}

export interface StoreConfig {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  storeEmail: string;
  currency: string;
  taxRate: number;        // default 0.21
  logoUrl?: string;
  primaryColor: string;
  language: 'es' | 'en';
}

export interface InventoryItem {
  productId: string;
  variantId: string;
  sku: string;
  stock: number;
  minStock: number;       // alert threshold
  location?: string;
  lastUpdated: string;
}

export interface DashboardStats {
  totalRevenue: number;
  totalOrders: number;
  totalProducts: number;
  totalCustomers: number;
  revenueToday: number;
  ordersToday: number;
  lowStockCount: number;
  topProducts: { productId: string; name: string; sold: number; revenue: number }[];
  revenueByDay: { date: string; revenue: number }[];
}

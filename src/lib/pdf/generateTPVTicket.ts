import { jsPDF } from 'jspdf';
import type { Ticket, Sale, PaymentMethod } from '@/types';

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  card: 'Tarjeta bancaria',
  bizum: 'Bizum',
  mixed: 'Mixto',
};

export interface GeneratedTPVTicket {
  blob: Blob;
  filename: string;
  download: () => void;
}

/**
 * Generates a narrow 80mm retail receipt-style PDF for TPV sales.
 */
export function generateTPVTicket(
  ticket: Ticket,
  sale?: Sale | null
): GeneratedTPVTicket {
  const width = 80; // 80mm thermal paper width
  const lineHeight = 4.2;
  const margin = 5;
  const contentWidth = width - margin * 2;

  // Estimate required height dynamically
  const estimatedItemsHeight = ticket.lines.length * 10;
  const discountHeight = sale && sale.discount > 0 ? 6 : 0;
  const cashHeight =
    ticket.paymentMethod === 'cash' && ticket.cashGiven !== undefined ? 10 : 0;
  const height = Math.max(135, 95 + estimatedItemsHeight + discountHeight + cashHeight);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [width, height],
  });

  let y = 8;

  const centerText = (text: string, fontSize: number, bold = false) => {
    doc.setFont('courier', bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.text(text, width / 2, y, { align: 'center' });
    y += lineHeight;
  };

  const dashedLine = () => {
    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    doc.text('-'.repeat(42), width / 2, y, { align: 'center' });
    y += lineHeight;
  };

  const leftRight = (left: string, right: string, fontSize = 8, bold = false) => {
    doc.setFont('courier', bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.text(left, margin, y);
    doc.text(right, width - margin, y, { align: 'right' });
    y += lineHeight;
  };

  // ── STORE HEADER ──
  centerText(ticket.storeName.toUpperCase(), 12, true);
  y += 0.5;
  centerText('Fashion Store Demo, S.L.', 7.5);
  centerText('NIF: B-00000000 (DEMOSTRACIÓN)', 7.5);
  centerText(ticket.storeAddress, 7);
  y += 1;
  dashedLine();

  // ── TICKET META ──
  const created = new Date(ticket.createdAt);
  const dateStr = created.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timeStr = created.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  leftRight(`Ticket: ${ticket.id}`, '', 7.5, true);
  leftRight(`Fecha: ${dateStr}`, `Hora: ${timeStr}`, 7.5);
  leftRight(`Cajero/a: ${ticket.staffName}`, '', 7.5);
  dashedLine();

  // ── PRODUCTS TABLE HEADER ──
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.text('UD  ARTÍCULO', margin, y);
  doc.text('PVP    IMP.', width - margin, y, { align: 'right' });
  y += 3.5;
  dashedLine();

  // ── PRODUCTS LIST ──
  for (const line of ticket.lines) {
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);

    const qtyPrefix = `${String(line.quantity).padStart(2, ' ')}x `;
    const maxDescWidth = contentWidth - 2;
    const wrapped = doc.splitTextToSize(qtyPrefix + line.description, maxDescWidth) as string[];

    for (const part of wrapped) {
      doc.text(part, margin, y);
      y += 3.6;
    }

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    doc.text(
      `${line.unitPrice.toFixed(2)} €   ${line.total.toFixed(2)} €`,
      width - margin,
      y,
      { align: 'right' }
    );
    y += 4;
  }

  dashedLine();

  // ── TAX BREAKDOWN ──
  leftRight('Base imponible:', `${ticket.subtotal.toFixed(2)} €`, 8);
  leftRight('IVA (21%):', `${ticket.tax.toFixed(2)} €`, 8);

  if (sale && sale.discount > 0) {
    leftRight('Descuento:', `-${sale.discount.toFixed(2)} €`, 8);
  }

  y += 1;
  dashedLine();

  // ── TOTAL ──
  leftRight('TOTAL:', `${ticket.total.toFixed(2)} €`, 11, true);
  y += 1;

  // ── PAYMENT METHOD & CHANGE ──
  const methodLabel = PAYMENT_LABELS[ticket.paymentMethod] ?? ticket.paymentMethod;
  leftRight('Forma de pago:', methodLabel, 8);

  if (ticket.paymentMethod === 'cash' && ticket.cashGiven !== undefined) {
    leftRight('Entregado:', `${ticket.cashGiven.toFixed(2)} €`, 8);
    leftRight('Cambio:', `${(ticket.changeGiven ?? 0).toFixed(2)} €`, 8, true);
  }

  y += 2;
  dashedLine();

  // ── FOOTER ──
  centerText('¡Gracias por su visita!', 8, true);
  y += 1;
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.8);
  doc.text('TICKET DE DEMOSTRACIÓN', width / 2, y, { align: 'center' });
  y += 3.5;
  doc.text('SIN VALIDEZ FISCAL', width / 2, y, { align: 'center' });

  const filename = `${ticket.id}.pdf`;
  const blob = doc.output('blob');

  return {
    blob,
    filename,
    download: () => doc.save(filename),
  };
}

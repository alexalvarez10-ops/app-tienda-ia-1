import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface TicketProductItem {
  name: string;
  size?: string;
  color?: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface GenerateTicketInput {
  documentNumber: string;
  date?: Date;
  customerName?: string;
  customerEmail?: string;
  shippingAddress?: string;
  items: TicketProductItem[];
  subtotal: number;
  discountAmount?: number;
  discountCode?: string;
  shippingCost?: number;
  total: number;
  paymentMethodLabel: string;
}

/**
 * Generates an A4 demo order receipt PDF using jsPDF + jspdf-autotable
 * and returns it as a Blob for download.
 */
export function generateTicketPDF(data: GenerateTicketInput): Blob {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const now = data.date ?? new Date();
  const formattedDate = now.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const formattedTime = now.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  // ── Header ───────────────────────────────────────────────
  doc.setFillColor(0, 0, 0);
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('FASHION STORE', 14, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('COMPROBANTE DE PEDIDO ONLINE (DEMO)', 14, 21);

  doc.setFontSize(9);
  doc.text(`N.º ${data.documentNumber}`, pageWidth - 14, 14, { align: 'right' });
  doc.text(`${formattedDate} · ${formattedTime}`, pageWidth - 14, 21, { align: 'right' });

  // ── Demo Fiscal Data & Customer Info ─────────────────────
  doc.setTextColor(30, 30, 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Datos del Comercio (Demostración)', 14, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  doc.text('Fashion Store Demo, S.L.', 14, 44);
  doc.text('NIF: B-00000000 (DEMOSTRACIÓN)', 14, 49);
  doc.text('C/ Gran Vía 42, 28013 Madrid, España', 14, 54);
  doc.text('Tel: +34 900 000 000 · info@fashionstore-demo.es', 14, 59);

  if (data.customerName) {
    doc.setTextColor(30, 30, 30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Datos del Comprador', pageWidth / 2 + 6, 38);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(80, 80, 80);
    doc.text(data.customerName, pageWidth / 2 + 6, 44);
    if (data.customerEmail) {
      doc.text(data.customerEmail, pageWidth / 2 + 6, 49);
    }
    if (data.shippingAddress) {
      const splitAddr = doc.splitTextToSize(data.shippingAddress, pageWidth / 2 - 20);
      doc.text(splitAddr, pageWidth / 2 + 6, 54);
    }
  }

  // Divider
  doc.setDrawColor(220, 220, 220);
  doc.line(14, 66, pageWidth - 14, 66);

  // ── Products Table ───────────────────────────────────────
  const productRows = data.items.map((item) => {
    const variantInfo = [item.size, item.color].filter(Boolean).join(' · ');
    const displayName = variantInfo ? `${item.name}\n(${variantInfo})` : item.name;
    return [
      displayName,
      String(item.quantity),
      `${item.unitPrice.toFixed(2)} €`,
      `${item.total.toFixed(2)} €`,
    ];
  });

  autoTable(doc, {
    startY: 71,
    head: [['Producto', 'Cant.', 'Precio unit.', 'Total']],
    body: productRows,
    theme: 'grid',
    headStyles: {
      fillColor: [0, 0, 0],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    bodyStyles: {
      fontSize: 9,
      textColor: [30, 30, 30],
    },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { halign: 'center', cellWidth: 20 },
      2: { halign: 'right', cellWidth: 30 },
      3: { halign: 'right', cellWidth: 30 },
    },
    margin: { left: 14, right: 14 },
  });

  const afterProductsY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;

  // ── Tax Breakdown Table ──────────────────────────────────
  const baseImponible = parseFloat((data.total / 1.21).toFixed(2));
  const ivaAmount = parseFloat((data.total - baseImponible).toFixed(2));

  const summaryRows: string[][] = [
    ['Subtotal productos', `${data.subtotal.toFixed(2)} €`],
  ];

  if (data.discountAmount && data.discountAmount > 0) {
    const label = data.discountCode ? `Descuento (${data.discountCode})` : 'Descuento';
    summaryRows.push([label, `-${data.discountAmount.toFixed(2)} €`]);
  }

  summaryRows.push([
    'Gastos de envío',
    data.shippingCost && data.shippingCost > 0
      ? `${data.shippingCost.toFixed(2)} €`
      : 'GRATIS',
  ]);

  summaryRows.push(['Base Imponible', `${baseImponible.toFixed(2)} €`]);
  summaryRows.push(['IVA (21%)', `${ivaAmount.toFixed(2)} €`]);
  summaryRows.push(['TOTAL (IVA incluido)', `${data.total.toFixed(2)} €`]);

  autoTable(doc, {
    startY: afterProductsY + 8,
    head: [['Desglose Fiscal y Totales', 'Importe']],
    body: summaryRows,
    theme: 'plain',
    headStyles: {
      fillColor: [245, 240, 232],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      fontSize: 9,
    },
    bodyStyles: {
      fontSize: 9,
      textColor: [40, 40, 40],
    },
    columnStyles: {
      0: { cellWidth: 65 },
      1: { halign: 'right', cellWidth: 35 },
    },
    margin: { left: pageWidth - 114, right: 14 },
    didParseCell(hookData) {
      if (hookData.section === 'body' && hookData.row.index === summaryRows.length - 1) {
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.fontSize = 10;
        hookData.cell.styles.textColor = [0, 0, 0];
      }
    },
  });

  const afterTaxY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? afterProductsY + 55;

  // ── Payment Method ───────────────────────────────────────
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 30, 30);
  doc.text(`Método de pago: ${data.paymentMethodLabel}`, 14, afterTaxY + 12);

  // ── Watermark / Stamp ────────────────────────────────────
  doc.saveGraphicsState();
  doc.setTextColor(210, 210, 210);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(34);
  doc.text('DEMOSTRACIÓN', pageWidth / 2, pageHeight / 2, {
    align: 'center',
    angle: 35,
  });
  doc.setFontSize(16);
  doc.text('SIN VALIDEZ FISCAL', pageWidth / 2, pageHeight / 2 + 12, {
    align: 'center',
    angle: 35,
  });
  doc.restoreGraphicsState();

  // ── Footer ───────────────────────────────────────────────
  doc.setDrawColor(0, 0, 0);
  doc.line(14, pageHeight - 22, pageWidth - 14, pageHeight - 22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(180, 0, 0);
  doc.text(
    'DOCUMENTO DE DEMOSTRACIÓN — SIN VALIDEZ FISCAL',
    pageWidth / 2,
    pageHeight - 14,
    { align: 'center' }
  );

  return doc.output('blob');
}

export function downloadTicketBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

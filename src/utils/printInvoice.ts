import { Order, StoreSettings } from '../types';
import { getVerifiedAdvanceAmount, getNetDueOnDelivery } from './advanceDeliveryValidation';
import { getEffectivePaymentStatus } from './orderStatus';
import { sanitizePrintLogoUrl } from './orderValidation';

function escapeHtml(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function generateSingleInvoiceHtml(order: Order, activeSettings: Partial<StoreSettings>) {
  const storeName = escapeHtml(activeSettings?.storeName || 'UniqDrop');
  const storeNameHTML = storeName.replace(/(drop)/i, '<span style="color: #2563eb;">$1</span>');
  const safeLogo = sanitizePrintLogoUrl(activeSettings?.logoUrl);
  const logoUrl = safeLogo ? escapeHtml(safeLogo) : '';
  const storePhone = escapeHtml(activeSettings?.phone || '+8801914575749');
  const storeEmail = escapeHtml(activeSettings?.email || 'support@uniqdrop.com');
  const storeAddress = escapeHtml(activeSettings?.address || 'Kazi Office, 27 Road, Tongi West, Gazipur - 1751, Bangladesh');

  const itemsHtml = (order.items || [])
    .map((item) => {
      const varName = item.selectedVariant?.name || item.selectedVariation;
      const variants = [
        varName ? `Variant: <strong>${escapeHtml(varName)}</strong>` : '',
        item.selectedColor ? `Color: <strong>${escapeHtml(item.selectedColor)}</strong>` : '',
        item.selectedSize ? `Size: <strong>${escapeHtml(item.selectedSize)}</strong>` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      return `
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #e2e8f0;">
            <div style="font-weight: 600; color: #0f172a; font-size: 13px;">${escapeHtml(item.productName)}</div>
            ${variants ? `<div style="font-size: 11px; color: #334155; font-weight: 500; margin-top: 3px;">${variants}</div>` : ''}
          </td>
          <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: center; font-size: 13px; font-weight: 600; color: #0f172a;">
            ${Number(item.quantity) || 0}
          </td>
          <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: right; font-size: 13px; font-weight: 600; color: #0f172a;">
            ৳${Number(item.price || 0).toLocaleString()}
          </td>
          <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: right; font-size: 13px; font-weight: 600; color: #0f172a;">
            ৳${((Number(item.price) || 0) * (Number(item.quantity) || 0)).toLocaleString()}
          </td>
        </tr>
      `;
    })
    .join('');

  return `
    <div class="invoice-box">
      <div class="header">
        <div class="logo" style="display: flex; align-items: center; gap: 6px;">
          ${
            logoUrl
              ? `<img src="${logoUrl}" alt="${storeName}" style="height: 36px; max-width: 70px; object-fit: contain; display: inline-block;" />`
              : ''
          }
          <span style="font-weight: 700; font-size: 22px; color: #0f172a; letter-spacing: 0.005em;">${storeNameHTML}</span>
        </div>
        <div class="invoice-title">
          <h2>ORDER INVOICE</h2>
          <h1>${escapeHtml(order.id)}</h1>
          <div style="font-size: 11px; color: #475569; font-weight: 500; margin-top: 2px;">
            Date: ${escapeHtml(new Date(order.createdAt).toLocaleDateString())}
          </div>
        </div>
      </div>

      <div class="info-grid">
        <div class="info-card">
          <h4>Customer Info</h4>
          <p><strong>Name:</strong> ${escapeHtml(order.customerName)}</p>
          <p><strong>Phone:</strong> ${escapeHtml(order.customerPhone)}</p>
          <p><strong>Email:</strong> ${escapeHtml(order.customerEmail || order.shippingAddress?.email || 'N/A')}</p>
          <p><strong>Payment:</strong> ${(() => {
            const method = order.paymentMethod || 'Cash on Delivery';
            const isCod = method.toLowerCase().includes('cash on delivery') || method.toLowerCase() === 'cod';
            const effectivePayStatus = getEffectivePaymentStatus(order);
            return escapeHtml(
              isCod && effectivePayStatus !== 'Paid'
                ? method.toUpperCase()
                : `${method.toUpperCase()} (${effectivePayStatus})`
            );
          })()}</p>
        </div>
        <div class="info-card">
          <h4>Shipping Address</h4>
          <p><strong>Location:</strong> ${(() => {
            const addr = (order.shippingAddress?.address || '').trim().replace(/,\s*$/, '');
            const thana = (order.shippingAddress?.thana || '').trim().replace(/,\s*$/, '');
            const dist = (order.shippingAddress?.district || '').trim().replace(/,\s*$/, '');
            const parts: string[] = [];
            if (addr) parts.push(addr);
            if (thana) parts.push(thana);
            if (dist) parts.push(dist);
            return escapeHtml(parts.join(', ') || 'N/A');
          })()}</p>
          <p><strong>Delivery Zone:</strong> ${escapeHtml(order.deliveryLocation)}</p>
        </div>
      </div>

      ${(() => {
        let rawNote = (
          order.courier?.deliveryNote ||
          (order.courier as any)?.note ||
          order.customerNotes ||
          order.shippingAddress?.orderNotes ||
          ''
        ).trim();
        if (!rawNote || rawNote.startsWith('[ADVANCE PAYMENT]')) return '';
        let cleanNote = rawNote
          .replace(/^Manual order created from admin panel\s*/i, '')
          .replace(/^\[[^\]]*Staff\]:\s*/i, '')
          .replace(/^\[[^\]]+\]:\s*/i, '')
          .trim();
        if (!cleanNote || cleanNote === 'Manual order created from admin panel') return '';
        return `
        <div style="background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 10px 14px; margin-bottom: 20px; font-size: 11.5px; color: #334155; line-height: 1.5;">
          <strong style="color: #0f172a;">Note:</strong> ${escapeHtml(cleanNote)}
        </div>
        `;
      })()}

      <table>
        <thead>
          <tr>
            <th>Item & Variant Details</th>
            <th style="text-align: center;">Qty</th>
            <th style="text-align: right;">Price</th>
            <th style="text-align: right;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>

      <table class="summary-table">
        <tr>
          <td style="color: #334155; font-weight: 500;">Subtotal:</td>
          <td style="text-align: right; font-weight: 600; color: #0f172a;">৳${Number(order.subtotal || 0).toLocaleString()}</td>
        </tr>
        <tr>
          <td style="color: #334155; font-weight: 500;">Delivery Charge:</td>
          <td style="text-align: right; font-weight: 600; color: #0f172a;">৳${Number(order.deliveryFee || 0).toLocaleString()}</td>
        </tr>
        ${
          order.discountAmount
            ? `
        <tr>
          <td style="color: #16a34a; font-weight: 500;">Discount:</td>
          <td style="text-align: right; font-weight: 600; color: #16a34a;">-৳${Number(order.discountAmount || 0).toLocaleString()}</td>
        </tr>
        `
            : ''
        }
        <tr>
          <td class="summary-total">Total Amount:</td>
          <td class="summary-total" style="text-align: right;">৳${Number(order.totalAmount || 0).toLocaleString()}</td>
        </tr>
        ${
          order.advancePayment && order.advancePayment.required
            ? order.advancePayment.verified === true
              ? `
        <tr>
          <td style="color: #047857; font-weight: 500; font-size: 12px; padding-top: 6px;">Advance Delivery Charge Paid (Verified • ${escapeHtml(order.advancePayment.method)}${order.advancePayment.trxId ? ` • Trx: ${escapeHtml(order.advancePayment.trxId)}` : ''}):</td>
          <td style="text-align: right; font-weight: 600; color: #047857; font-size: 12px; padding-top: 6px;">-৳${getVerifiedAdvanceAmount(order).toLocaleString()}</td>
        </tr>
        <tr>
          <td style="color: #0f172a; font-weight: 700; font-size: 14px; border-top: 1px dashed #cbd5e1; padding-top: 6px;">Net Due on Delivery (বাকি প্রদেয়):</td>
          <td style="text-align: right; font-weight: 700; color: #2563eb; font-size: 15px; border-top: 1px dashed #cbd5e1; padding-top: 6px;">৳${getNetDueOnDelivery(order).toLocaleString()}</td>
        </tr>
        `
              : `
        <tr>
          <td style="color: #b45309; font-weight: 500; font-size: 12px; padding-top: 6px;">Advance Charge Claimed (Pending Verification • ${escapeHtml(order.advancePayment.method)}${order.advancePayment.trxId ? ` • Trx: ${escapeHtml(order.advancePayment.trxId)}` : ''}):</td>
          <td style="text-align: right; font-weight: 600; color: #b45309; font-size: 12px; padding-top: 6px;">৳${Number(order.advancePayment.amount || 0).toLocaleString()} (Unverified)</td>
        </tr>
        <tr>
          <td style="color: #0f172a; font-weight: 700; font-size: 14px; border-top: 1px dashed #cbd5e1; padding-top: 6px;">Net Due on Delivery (বাকি প্রদেয়):</td>
          <td style="text-align: right; font-weight: 700; color: #2563eb; font-size: 15px; border-top: 1px dashed #cbd5e1; padding-top: 6px;">৳${getNetDueOnDelivery(order).toLocaleString()}</td>
        </tr>
        `
            : ''
        }
      </table>

      <div class="footer">
        <p>Thank you for shopping with <strong>${storeName}</strong>!</p>
        <p>Phone: ${storePhone} | Email: ${storeEmail} | Location: ${storeAddress}</p>
      </div>
    </div>
  `;
}

function getBaseInvoiceCss() {
  return `
    @page {
      size: A4;
      margin: 15mm;
    }
    body {
      font-family: 'Inter', 'Noto Sans Bengali', 'Nirmala UI', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 20px;
      font-size: 13px;
      line-height: 1.5;
    }
    .invoice-box {
      max-width: 800px;
      margin: auto;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 28px;
      background: #ffffff;
      page-break-after: always;
      break-after: page;
      margin-bottom: 24px;
    }
    .invoice-box:last-child {
      page-break-after: auto;
      break-after: auto;
      margin-bottom: 0;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #2563eb;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .logo {
      font-size: 30px;
      font-weight: 700;
      letter-spacing: -0.5px;
      font-family: 'Inter', sans-serif;
    }
    .invoice-title {
      text-align: right;
    }
    .invoice-title h2 {
      margin: 0;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: #475569;
      font-weight: 700;
    }
    .invoice-title h1 {
      margin: 2px 0 0 0;
      font-size: 22px;
      font-weight: 700;
      color: #0f172a;
    }
    .info-grid {
      display: flex;
      gap: 20px;
      margin-bottom: 24px;
    }
    .info-card {
      flex: 1;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 14px;
    }
    .info-card h4 {
      margin: 0 0 8px 0;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #334155;
      font-weight: 700;
    }
    .info-card p {
      margin: 0 0 5px 0;
      font-size: 12px;
      color: #1e293b;
      font-weight: 500;
    }
    .info-card p strong {
      font-weight: 600;
      color: #0f172a;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
    }
    th {
      background: #f1f5f9;
      color: #334155;
      font-weight: 700;
      text-align: left;
      padding: 10px;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      border-bottom: 2px solid #cbd5e1;
    }
    .summary-table {
      width: 340px;
      margin-left: auto;
      margin-bottom: 20px;
    }
    .summary-table td {
      padding: 6px 0;
      font-size: 13px;
    }
    .summary-total {
      border-top: 2px solid #0f172a;
      font-size: 16px !important;
      font-weight: 700;
      color: #2563eb;
      padding-top: 10px !important;
    }
    .footer {
      border-top: 1px solid #e2e8f0;
      padding-top: 16px;
      text-align: center;
      font-size: 11px;
      color: #475569;
      font-weight: 500;
    }
    @media print {
      body { padding: 0; }
      .invoice-box { border: none; padding: 0; margin-bottom: 0; }
    }
  `;
}

function buildPrintableInvoiceDoc(title: string, bodyHtml: string, includeAutoPrintScript: boolean): string {
  const autoPrintScript = includeAutoPrintScript
    ? `
        <script>
          function triggerPrint() {
            if (window.__uniqdropPrinted) return;
            window.__uniqdropPrinted = true;
            if (document.fonts && document.fonts.ready) {
              document.fonts.ready.then(function() {
                setTimeout(function() { window.print(); }, 120);
              });
            } else {
              setTimeout(function() { window.print(); }, 250);
            }
          }
          if (document.readyState === 'complete') {
            triggerPrint();
          } else {
            window.onload = triggerPrint;
          }
        </script>`
    : '';

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${escapeHtml(title)}</title>
        <meta charset="utf-8" />
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Noto+Sans+Bengali:wght@400;500;600;700;800&display=swap" rel="stylesheet">
        <style>${getBaseInvoiceCss()}</style>
      </head>
      <body>
        ${bodyHtml}
        ${autoPrintScript}
      </body>
    </html>
  `;
}

export function printOrderInvoice(order: Order, settings?: Partial<StoreSettings>) {
  let activeSettings: Partial<StoreSettings> = {};
  try {
    const saved = localStorage.getItem('uniqdrop_store_settings');
    if (saved) activeSettings = JSON.parse(saved);
  } catch {}
  if (settings) activeSettings = { ...activeSettings, ...settings };

  const invoiceHtml = generateSingleInvoiceHtml(order, activeSettings);
  executePrint(`Invoice - ${order.id}`, invoiceHtml);
}

export function printBatchInvoices(orders: Order[], settings?: Partial<StoreSettings>) {
  if (!orders || orders.length === 0) return;
  let activeSettings: Partial<StoreSettings> = {};
  try {
    const saved = localStorage.getItem('uniqdrop_store_settings');
    if (saved) activeSettings = JSON.parse(saved);
  } catch {}
  if (settings) activeSettings = { ...activeSettings, ...settings };

  const invoicesHtml = orders.map((o) => generateSingleInvoiceHtml(o, activeSettings)).join('');
  executePrint(`Batch Invoices (${orders.length} orders)`, invoicesHtml);
}

function executePrint(title: string, bodyHtml: string) {
  try {
    const printWindow = window.open('', '_blank', 'width=850,height=950');
    if (printWindow && !printWindow.closed) {
      try {
        printWindow.opener = null;
      } catch {}
      printWindow.document.open();
      printWindow.document.write(buildPrintableInvoiceDoc(title, bodyHtml, true));
      printWindow.document.close();
      return;
    }
  } catch (err) {
    console.error('Failed to open print window:', err);
  }

  const printFrame = document.createElement('iframe');
  printFrame.style.position = 'fixed';
  printFrame.style.right = '0';
  printFrame.style.bottom = '0';
  printFrame.style.width = '0';
  printFrame.style.height = '0';
  printFrame.style.border = '0';
  document.body.appendChild(printFrame);

  const frameDoc = printFrame.contentWindow?.document || printFrame.contentDocument;
  if (frameDoc) {
    frameDoc.open();
    frameDoc.write(buildPrintableInvoiceDoc(title, bodyHtml, false));
    frameDoc.close();
    const cleanup = () => {
      try {
        if (printFrame.parentNode) {
          printFrame.parentNode.removeChild(printFrame);
        }
      } catch {}
    };
    setTimeout(() => {
      try {
        printFrame.contentWindow?.focus();
        printFrame.contentWindow?.print();
      } catch {}
      setTimeout(cleanup, 3000);
    }, 400);
  }
}

export { printOrderShippingLabel, printBatchShippingLabels } from './printLabel';

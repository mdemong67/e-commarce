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

function generateSingleShippingLabelHtml(order: Order, activeSettings: Partial<StoreSettings>) {
  const storeName = escapeHtml(activeSettings?.storeName || 'UniqDrop');
  const safeLogo = sanitizePrintLogoUrl(activeSettings?.logoUrl);
  const logoUrl = safeLogo ? escapeHtml(safeLogo) : '';
  const storePhone = escapeHtml(activeSettings?.phone || '+8801914575749');

  const orderDate = new Date(order.createdAt);
  const formattedDate = escapeHtml(
    !isNaN(orderDate.getTime())
      ? orderDate.toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        })
      : new Date().toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        })
  );

  // 1. Resolve Courier Information directly from order.courier (no PII localStorage dependency)
  const courierName = order.courier?.courierName;
  const trackingCode = order.courier?.trackingCode;
  const consignmentId = order.courier?.consignmentId;

  // 2. Steadfast/Courier Parcel Entry QR: encodes the parcel / consignment ID directly (just like courier label)
  const parcelIdForQr = consignmentId || trackingCode || order.id;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=0&data=${encodeURIComponent(
    parcelIdForQr
  )}`;

  const paymentMethod = order.paymentMethod || 'Cash on Delivery';
  const isCod =
    paymentMethod.toLowerCase().includes('cash on delivery') ||
    paymentMethod.toLowerCase() === 'cod';
  const effectivePayStatus = getEffectivePaymentStatus(order);
  const paymentText = escapeHtml(
    isCod && effectivePayStatus !== 'Paid'
      ? 'Cash on Delivery'
      : `${paymentMethod} (${effectivePayStatus})`
  );

  const itemsHtml = (order.items || [])
    .map((item) => {
      const varName = item.selectedVariant?.name || item.selectedVariation;
      const variants = [
        varName ? `${escapeHtml(varName)}` : '',
        item.selectedColor ? `${escapeHtml(item.selectedColor)}` : '',
        item.selectedSize ? `${escapeHtml(item.selectedSize)}` : '',
      ]
        .filter(Boolean)
        .join(' / ');

      return `
        <div class="product-item">
          <div style="flex: 2; padding-right: 6px;">
            <div style="font-size: 10.5px; font-weight: 500; color: #0f172a; line-height: 1.32;">${escapeHtml(item.productName)}</div>
            ${
              variants
                ? `<div style="font-size: 9.5px; color: #64748b; font-weight: 500; margin-top: 1.5px; line-height: 1.25;">Var: ${variants}</div>`
                : ''
            }
          </div>
          <div style="width: 20px; text-align: center; font-size: 10.5px; font-weight: 500; color: #0f172a; line-height: 1.32;">${Number(item.quantity) || 0}</div>
          <div style="width: 44px; text-align: right; font-size: 10.5px; font-weight: 500; color: #0f172a; line-height: 1.32;">৳${Number(item.price || 0).toLocaleString()}</div>
          <div style="width: 48px; text-align: right; font-size: 10.5px; font-weight: 500; color: #0f172a; line-height: 1.32;">৳${((Number(item.price) || 0) * (Number(item.quantity) || 0)).toLocaleString()}</div>
        </div>
      `;
    })
    .join('');

  let advanceHtml = '';
  if (order.advancePayment && order.advancePayment.required) {
    const isVerified = order.advancePayment.verified === true;
    const verifiedAdv = getVerifiedAdvanceAmount(order);
    const netDue = getNetDueOnDelivery(order);
    advanceHtml = isVerified
      ? `
      <div style="margin-top: 4px; padding-top: 4px; border-top: 1px dashed #cbd5e1; font-size: 11px; font-weight: 500;">
        <div style="display: flex; justify-content: space-between; color: #047857; font-weight: 500; font-size: 11px;">
          <span>Advance Verified (${escapeHtml(order.advancePayment.method)}):</span>
          <span>-৳${verifiedAdv.toLocaleString()}</span>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: 600; color: #0f172a; margin-top: 2px;">
          <span>Cash to Collect (বাকি):</span>
          <span style="color: #2563eb; font-weight: 700;">৳${netDue.toLocaleString()}</span>
        </div>
      </div>
    `
      : `
      <div style="margin-top: 4px; padding-top: 4px; border-top: 1px dashed #cbd5e1; font-size: 11px; font-weight: 500;">
        <div style="display: flex; justify-content: space-between; color: #b45309; font-weight: 500; font-size: 10.5px;">
          <span>Advance Pending (${escapeHtml(order.advancePayment.method)}):</span>
          <span>৳${Number(order.advancePayment.amount || 0).toLocaleString()} (Unverified)</span>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: 600; color: #0f172a; margin-top: 2px;">
          <span>Cash to Collect (বাকি):</span>
          <span style="color: #2563eb; font-weight: 700;">৳${netDue.toLocaleString()}</span>
        </div>
      </div>
    `;
  }

  // Note Resolution: ONLY customer checkout note or manually entered courier delivery note
  let rawNote = (
    order.courier?.deliveryNote ||
    (order.courier as any)?.note ||
    order.customerNotes ||
    order.shippingAddress?.orderNotes ||
    ''
  ).trim();

  let cleanNote = '';
  if (rawNote && !rawNote.startsWith('[ADVANCE PAYMENT]')) {
    let temp = rawNote;
    temp = temp.replace(/^Manual order created from admin panel\s*/i, '').trim();
    temp = temp.replace(/^\[[^\]]*Staff\]:\s*/i, '').trim();
    temp = temp.replace(/^\[[^\]]+\]:\s*/i, '').trim();
    if (temp && temp !== 'Manual order created from admin panel') {
      cleanNote = escapeHtml(temp);
    }
  }

  return `
    <div class="label-card">
      <div class="header-row">
        <div class="brand-box">
          ${
            logoUrl
              ? `<img src="${logoUrl}" alt="${storeName}" class="brand-logo" />`
              : ''
          }
          <div class="brand-title">
            ${storeName.replace(/(drop)/i, '<span>$1</span>')}
          </div>
        </div>
        <div class="qr-box" title="Parcel ID: ${escapeHtml(parcelIdForQr)}">
          <img src="${qrUrl}" alt="QR" />
        </div>
      </div>

      <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #cbd5e1; padding-bottom: 2.5px; margin-top: 5px; margin-bottom: 4px;">
        <div class="receipt-title">Shipping Label</div>
        <div class="receipt-id">Parcel ID: ${escapeHtml(consignmentId || trackingCode || order.id)}</div>
      </div>

      <div class="meta-list">
        <div class="meta-item">
          <span class="meta-label">Customer:</span>
          <span class="meta-value">${escapeHtml(order.customerName)}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Phone:</span>
          <span class="meta-value">${escapeHtml(order.customerPhone)}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Address:</span>
          <span class="meta-value">${escapeHtml(
            [
              (order.shippingAddress?.address || '').trim().replace(/,\s*$/, ''),
              (order.shippingAddress?.thana || '').trim().replace(/,\s*$/, ''),
              (order.shippingAddress?.district || '').trim().replace(/,\s*$/, ''),
            ]
              .filter(Boolean)
              .join(', ') || 'N/A'
          )}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Date:</span>
          <span class="meta-value">${formattedDate}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Payment:</span>
          <span class="meta-value">${paymentText}</span>
        </div>
      </div>

      ${
        cleanNote
          ? `
      <div class="note-box">
        <span class="note-label">Note:</span> ${cleanNote}
      </div>
      `
          : ''
      }

      <div class="products-section">
        <div class="products-header">
          <div style="flex: 2;">Product</div>
          <div style="width: 20px; text-align: center;">Qty</div>
          <div style="width: 42px; text-align: right;">Price</div>
          <div style="width: 46px; text-align: right;">Total</div>
        </div>
        ${itemsHtml}
      </div>

      <div class="label-bottom">
        <div class="summary-row">
          <div>Delivery Fee: <span style="font-weight: 500;">${
            order.deliveryFee === 0 ? 'Free' : '৳' + Number(order.deliveryFee || 0)
          }</span>${
            Number(order.discountAmount || 0) > 0
              ? ` · Disc: <span style="font-weight: 500;">-৳${Number(order.discountAmount).toLocaleString()}</span>`
              : ''
          }</div>
          <div class="total-highlight">Total: <span>৳${Number(order.totalAmount || 0).toLocaleString()}</span></div>
        </div>

        ${advanceHtml}

        <div class="footer-note">
          ${storeName} | Support: ${storePhone}
        </div>
      </div>
    </div>
  `;
}

function getBaseLabelCss() {
  return `
    @page {
      size: 72mm 98mm;
      margin: 0;
    }
    * {
      box-sizing: border-box;
    }
    body {
      font-family: 'Inter', 'Noto Sans Bengali', 'Nirmala UI', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #f1f5f9;
      margin: 0;
      padding: 10px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      font-size: 10.5px;
      font-weight: 500;
      line-height: 1.3;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .label-card {
      width: 72mm;
      max-width: 72mm;
      height: 98mm;
      max-height: 98mm;
      background: #ffffff;
      border: 1px dashed #94a3b8;
      border-radius: 6px;
      padding: 2.5mm 3mm 3mm 3mm;
      position: relative;
      page-break-after: always;
      break-after: page;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .label-card:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .header-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 6px;
      margin-bottom: 3.5px;
    }
    .brand-box {
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .brand-logo {
      height: 20px;
      max-width: 75px;
      object-fit: contain;
      margin-bottom: 1px;
    }
    .brand-title {
      font-size: 14.5px;
      font-weight: 700;
      color: #0f172a;
      letter-spacing: -0.3px;
      line-height: 1.1;
    }
    .brand-title span {
      color: #2563eb;
    }
    .qr-box {
      width: 38px;
      height: 38px;
      border: 1px solid #e2e8f0;
      border-radius: 4px;
      padding: 1px;
      background: #ffffff;
      flex-shrink: 0;
    }
    .qr-box img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }
    .receipt-title {
      font-size: 10px;
      font-weight: 600;
      color: #0f172a;
      letter-spacing: 0.1px;
      line-height: 1.3;
    }
    .receipt-id {
      font-size: 10px;
      font-weight: 500;
      color: #2563eb;
      line-height: 1.3;
    }
    .meta-list {
      margin-bottom: 4px;
    }
    .meta-item {
      margin-bottom: 2px;
      display: flex;
      align-items: baseline;
      gap: 5px;
      font-size: 10.5px;
      font-weight: 500;
      line-height: 1.32;
    }
    .meta-label {
      font-weight: 500;
      color: #64748b;
      min-width: 58px;
      font-size: 10.5px;
      flex-shrink: 0;
      line-height: 1.32;
    }
    .meta-value {
      font-weight: 500;
      color: #0f172a;
      flex: 1;
      word-break: break-word;
      font-size: 10.5px;
      line-height: 1.32;
    }
    .font-semibold {
      font-weight: 500;
    }
    .font-medium {
      font-weight: 500;
    }
    .font-bold {
      font-weight: 500;
    }
    .note-box {
      border: 1px dashed #cbd5e1;
      background: #f8fafc;
      padding: 2.5px 5px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 500;
      margin-bottom: 4px;
      color: #334155;
      line-height: 1.3;
    }
    .note-label {
      font-weight: 500;
      color: #0f172a;
    }
    .products-section {
      border-top: 1px solid #cbd5e1;
      padding: 3.5px 0 1px 0;
      margin: 4px 0 0 0;
      flex: 1;
    }
    .products-header {
      display: flex;
      font-size: 10.5px;
      font-weight: 500;
      color: #64748b;
      margin-bottom: 3.5px;
      padding-bottom: 2px;
      border-bottom: 0.5px solid #f1f5f9;
      line-height: 1.25;
    }
    .product-item {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      font-size: 10.5px;
      font-weight: 500;
      margin-bottom: 6.5px;
      line-height: 1.32;
    }
    .product-item:last-child {
      margin-bottom: 0;
    }
    .label-bottom {
      margin-top: auto;
      border-top: 1px solid #cbd5e1;
      padding-top: 2.5px;
      flex-shrink: 0;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11px;
      font-weight: 500;
      color: #0f172a;
      margin-top: 0;
    }
    .total-highlight {
      font-size: 11px;
      font-weight: 600;
      color: #2563eb;
    }
    .total-highlight span {
      color: #2563eb;
      font-weight: 600;
      font-size: 11px;
    }
    .footer-note {
      margin-top: 2px;
      text-align: center;
      font-size: 8px;
      font-weight: 500;
      color: #64748b;
      letter-spacing: 0.1px;
      padding-bottom: 0.5mm;
    }
    @media print {
      html, body {
        width: 72mm !important;
        height: 98mm !important;
        background: #ffffff !important;
        padding: 0 !important;
        margin: 0 !important;
        display: block !important;
      }
      .label-card {
        border: none !important;
        border-radius: 0 !important;
        padding: 2mm 2.5mm !important;
        width: 72mm !important;
        max-width: 72mm !important;
        height: 98mm !important;
        max-height: 98mm !important;
        margin: 0 !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
        display: flex !important;
        flex-direction: column !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
      }
    }
  `;
}

function buildPrintableLabelDoc(title: string, bodyHtml: string, includeAutoPrintScript: boolean): string {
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
              setTimeout(function() { window.print(); }, 300);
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
        <style>${getBaseLabelCss()}</style>
      </head>
      <body>
        ${bodyHtml}
        ${autoPrintScript}
      </body>
    </html>
  `;
}

export function printOrderShippingLabel(order: Order, settings?: Partial<StoreSettings>) {
  let activeSettings: Partial<StoreSettings> = {};
  try {
    const saved = localStorage.getItem('uniqdrop_store_settings');
    if (saved) activeSettings = JSON.parse(saved);
  } catch {}
  if (settings) activeSettings = { ...activeSettings, ...settings };

  const labelHtml = generateSingleShippingLabelHtml(order, activeSettings);
  executePrint(`Shipping Label - ${order.id}`, labelHtml);
}

export function printBatchShippingLabels(orders: Order[], settings?: Partial<StoreSettings>) {
  if (!orders || orders.length === 0) return;
  let activeSettings: Partial<StoreSettings> = {};
  try {
    const saved = localStorage.getItem('uniqdrop_store_settings');
    if (saved) activeSettings = JSON.parse(saved);
  } catch {}
  if (settings) activeSettings = { ...activeSettings, ...settings };

  const labelsHtml = orders.map((o) => generateSingleShippingLabelHtml(o, activeSettings)).join('');
  executePrint(`Batch Shipping Labels (${orders.length} orders)`, labelsHtml);
}

function executePrint(title: string, bodyHtml: string) {
  try {
    const printWindow = window.open('', '_blank', 'width=450,height=650');
    if (printWindow && !printWindow.closed) {
      try {
        printWindow.opener = null;
      } catch {}
      printWindow.document.open();
      printWindow.document.write(buildPrintableLabelDoc(title, bodyHtml, true));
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
    frameDoc.write(buildPrintableLabelDoc(title, bodyHtml, false));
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

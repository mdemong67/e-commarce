export const DEFAULT_POLICIES = {
  replacementPolicy: `At UniqDrop, we are committed to delivering genuine, quality-checked products. If you receive an item with any defect or transit issue, our straightforward replacement process ensures your complete satisfaction.

1. Eligibility for Replacement:
• You may request a 1-to-1 replacement within 7 calendar days from the date of parcel delivery.
• The product must be unused, unwashed, and in its original condition with all accessories, parts, tags, and packaging intact.
• An unboxing video or clear photos taken upon package arrival are required to verify manufacturing defects, transit damage, or missing components.

2. What Is Covered:
• Defective items, non-functional hardware, or electronic components with factory faults.
• Incorrect product, variant, color, or model received against your order confirmation.
• Physical damage sustained during courier transit.

3. What Is Not Covered:
• Normal wear and tear, accidental dropping, liquid ingress, or physical abuse.
• Damage resulting from improper electrical voltage, misuse, or unauthorized modification.
• Consumable components or promotional giveaway freebies.

4. How to Request a Replacement:
• Contact our Customer Care helpline via WhatsApp (+8801914575749) or email (support@uniqdrop.com) with your Order ID and photo/video proof.
• Our support team will review your claim and arrange courier pickup or dispatch a brand-new replacement within 24 to 48 hours at zero additional cost to you.`,

  shippingPolicy: `UniqDrop provides fast, insured, and dependable nationwide shipping across all 64 districts of Bangladesh through certified logistics partners.

1. Delivery Coverage & Estimated Times:
• Inside Dhaka City: 24 to 48 hours via express courier.
• Dhaka Suburbs (Savar, Gazipur, Narayanganj, Keraniganj): 24 to 48 hours.
• Outside Dhaka (All Other Districts): 48 to 72 hours via Steadfast / Pathao Courier.

2. Shipping Charges:
• Inside Dhaka: Flat rate ৳60.
• Dhaka Suburbs & Outside Dhaka: Flat rate ৳120.
• Free Shipping: All orders above ৳3,000 automatically qualify for 100% Free Nationwide Delivery.

3. Cash on Delivery (COD) & Parcel Verification:
• Cash on Delivery is available across all serviceable delivery zones in Bangladesh.
• You are welcome to inspect the outer security seal and package condition in the courier rider’s presence before making your payment.
• Please ensure your phone number remains active after placing an order, as our dispatch team or courier rider may call for address confirmation.

4. Order Tracking:
• As soon as your order is dispatched, a real-time tracking code is sent via SMS. You can also track your shipment status anytime directly on our website using your Order ID.`,

  privacyPolicy: `UniqDrop respects your privacy and is dedicated to safeguarding your personal data. This policy outlines how your information is collected, protected, and used.

1. Information We Collect:
• To fulfill and deliver your orders, we collect your name, delivery address, active phone number, and optional email address.
• We automatically collect standard device logs, IP address, and browser cookies to maintain site security, remember your cart, and improve your shopping experience.

2. Financial & Payment Data:
• We do not store any credit card credentials, debit card numbers, or Mobile Financial Service (bKash, Nagad, Rocket) PINs/passwords on our servers.
• All online transactions are processed directly through encrypted, PCI-DSS compliant third-party payment gateways.

3. How Your Information Is Used:
• To verify, process, package, and deliver your orders.
• To send automated SMS or WhatsApp order confirmations and courier tracking updates.
• To provide dedicated customer care, replacement support, or response to your inquiries.

4. Data Sharing & Security:
• Your delivery details are shared strictly with certified courier partners solely for parcel delivery.
• We never sell, rent, lease, or monetize your personal information to third-party marketing companies or advertisers.
• Industry-standard SSL encryption and modern security safeguards are applied across our entire platform.`,

  termsAndConditions: `Welcome to UniqDrop. By accessing our website, browsing our catalog, or placing an order, you agree to comply with and be bound by the following terms and conditions.

1. Order Placement & Confirmation:
• Submitting an order represents an offer to purchase the specified items.
• For Cash on Delivery orders, our verification team may place a brief phone call or send an SMS confirmation before parcels are handed over to couriers.
• Repeated deliberate cancellations or fraudulent fake orders will result in phone number blacklisting across our network.

2. Pricing & Product Descriptions:
• All product prices are listed in Bangladeshi Taka (৳) and include applicable retail taxes unless otherwise stated.
• We make every effort to display accurate photographs, specifications, and descriptions. Minor color variations may occur depending on screen displays.
• In the event of a genuine technical typographical pricing error, UniqDrop reserves the right to contact you for resolution or cancel the affected order.

3. Intellectual Property:
• All logos, graphics, product photography, text content, and software on this website are the property of UniqDrop and protected by applicable copyright laws.
• Unauthorized reproduction or republishing of any site material without written consent is strictly prohibited.

4. Limitation of Liability:
• UniqDrop will not be liable for indirect, incidental, or courier delays caused by unavoidable natural disasters, nationwide strikes, or incorrect address entries by the customer.
• For questions or dispute resolutions, contact our support team at support@uniqdrop.com.`,

  refundPolicy: `We strive to make every purchase at UniqDrop completely risk-free. If a replacement cannot be provided or an order is cancelled prior to shipment, our refund process is fast and transparent.

1. Refund Eligibility:
• Pre-paid orders cancelled by the customer prior to shipment dispatch.
• Ordered items that become unavailable or out of stock after payment.
• Approved returns where a 1-to-1 replacement is unavailable or cannot be fulfilled within a reasonable timeframe.
• Duplicate payment deductions or over-charged transactions.

2. Refund Timelines & Methods:
• Online Payments (bKash, Nagad, Rocket): Processed within 3 to 5 business days to the source account.
• Credit / Debit Cards: Processed within 5 to 7 business days depending on your bank.
• Cash on Delivery (COD): Issued directly via bKash or Nagad upon product verification.

3. Non-Refundable Situations:
• Deliberate package rejection upon courier arrival without any product defect or valid reason.
• Items damaged due to customer misuse, improper electrical connections, or missing original packaging.
• Delivery charges already incurred once an item has been successfully dispatched and delivered undamaged.

4. How to Claim a Refund:
• Contact our Support Desk via WhatsApp (+8801914575749) or email (support@uniqdrop.com) with your Order ID, proof of transaction, and preferred refund receiving number.`,
};

export interface PolicyTemplateStoreContext {
  storeName?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  shippingFeeInsideDhaka?: number;
  shippingFeeOutsideDhaka?: number;
  freeShippingThreshold?: number;
}

/**
 * Generates Bangladeshi e-commerce default policy texts interpolated with live store settings
 * (storeName, support phone/WhatsApp, email, and delivery fees) so "Restore Default" never
 * inserts stale hardcoded contact numbers or shipping rates.
 */
export function buildDefaultPolicies(ctx?: PolicyTemplateStoreContext | null) {
  const storeName = ctx?.storeName?.trim() || 'UniqDrop';
  const whatsapp = (ctx?.whatsapp || ctx?.phone || '+8801914575749').trim();
  const email = (ctx?.email || 'support@uniqdrop.com').trim();
  const insideFee =
    typeof ctx?.shippingFeeInsideDhaka === 'number' && ctx.shippingFeeInsideDhaka >= 0
      ? Math.round(ctx.shippingFeeInsideDhaka)
      : 60;
  const outsideFee =
    typeof ctx?.shippingFeeOutsideDhaka === 'number' && ctx.shippingFeeOutsideDhaka >= 0
      ? Math.round(ctx.shippingFeeOutsideDhaka)
      : 120;
  const freeThreshold =
    typeof ctx?.freeShippingThreshold === 'number' && ctx.freeShippingThreshold > 0
      ? Math.round(ctx.freeShippingThreshold)
      : 3000;

  return {
    replacementPolicy: `At ${storeName}, we are committed to delivering genuine, quality-checked products. If you receive an item with any defect or transit issue, our straightforward replacement process ensures your complete satisfaction.

1. Eligibility for Replacement:
• You may request a 1-to-1 replacement within 7 calendar days from the date of parcel delivery.
• The product must be unused, unwashed, and in its original condition with all accessories, parts, tags, and packaging intact.
• An unboxing video or clear photos taken upon package arrival are required to verify manufacturing defects, transit damage, or missing components.

2. What Is Covered:
• Defective items, non-functional hardware, or electronic components with factory faults.
• Incorrect product, variant, color, or model received against your order confirmation.
• Physical damage sustained during courier transit.

3. What Is Not Covered:
• Normal wear and tear, accidental dropping, liquid ingress, or physical abuse.
• Damage resulting from improper electrical voltage, misuse, or unauthorized modification.
• Consumable components or promotional giveaway freebies.

4. How to Request a Replacement:
• Contact our Customer Care helpline via WhatsApp (${whatsapp}) or email (${email}) with your Order ID and photo/video proof.
• Our support team will review your claim and arrange courier pickup or dispatch a brand-new replacement within 24 to 48 hours at zero additional cost to you.`,

    shippingPolicy: `${storeName} provides fast, insured, and dependable nationwide shipping across all 64 districts of Bangladesh through certified logistics partners.

1. Delivery Coverage & Estimated Times:
• Inside Dhaka City: 24 to 48 hours via express courier.
• Dhaka Suburbs (Savar, Gazipur, Narayanganj, Keraniganj): 24 to 48 hours.
• Outside Dhaka (All Other Districts): 48 to 72 hours via Steadfast / Pathao Courier.

2. Shipping Charges:
• Inside Dhaka: Flat rate ৳${insideFee}.
• Dhaka Suburbs & Outside Dhaka: Flat rate ৳${outsideFee}.
• Free Shipping: All orders above ৳${freeThreshold.toLocaleString()} automatically qualify for 100% Free Nationwide Delivery.

3. Cash on Delivery (COD) & Parcel Verification:
• Cash on Delivery is available across all serviceable delivery zones in Bangladesh.
• You are welcome to inspect the outer security seal and package condition in the courier rider’s presence before making your payment.
• Please ensure your phone number remains active after placing an order, as our dispatch team or courier rider may call for address confirmation.

4. Order Tracking:
• As soon as your order is dispatched, a real-time tracking code is sent via SMS. You can also track your shipment status anytime directly on our website using your Order ID.`,

    privacyPolicy: `${storeName} respects your privacy and is dedicated to safeguarding your personal data. This policy outlines how your information is collected, protected, and used.

1. Information We Collect:
• To fulfill and deliver your orders, we collect your name, delivery address, active phone number, and optional email address.
• We automatically collect standard device logs, IP address, and browser cookies to maintain site security, remember your cart, and improve your shopping experience.

2. Financial & Payment Data:
• We do not store any credit card credentials, debit card numbers, or Mobile Financial Service (bKash, Nagad, Rocket) PINs/passwords on our servers.
• All online transactions are processed directly through encrypted, PCI-DSS compliant third-party payment gateways.

3. How Your Information Is Used:
• To verify, process, package, and deliver your orders.
• To send automated SMS or WhatsApp order confirmations and courier tracking updates.
• To provide dedicated customer care, replacement support, or response to your inquiries.

4. Data Sharing & Security:
• Your delivery details are shared strictly with certified courier partners solely for parcel delivery.
• We never sell, rent, lease, or monetize your personal information to third-party marketing companies or advertisers.
• Industry-standard SSL encryption and modern security safeguards are applied across our entire platform.`,

    termsAndConditions: `Welcome to ${storeName}. By accessing our website, browsing our catalog, or placing an order, you agree to comply with and be bound by the following terms and conditions.

1. Order Placement & Confirmation:
• Submitting an order represents an offer to purchase the specified items.
• For Cash on Delivery orders, our verification team may place a brief phone call or send an SMS confirmation before parcels are handed over to couriers.
• Repeated deliberate cancellations or fraudulent fake orders will result in phone number blacklisting across our network.

2. Pricing & Product Descriptions:
• All product prices are listed in Bangladeshi Taka (৳) and include applicable retail taxes unless otherwise stated.
• We make every effort to display accurate photographs, specifications, and descriptions. Minor color variations may occur depending on screen displays.
• In the event of a genuine technical typographical pricing error, ${storeName} reserves the right to contact you for resolution or cancel the affected order.

3. Intellectual Property:
• All logos, graphics, product photography, text content, and software on this website are the property of ${storeName} and protected by applicable copyright laws.
• Unauthorized reproduction or republishing of any site material without written consent is strictly prohibited.

4. Limitation of Liability:
• ${storeName} will not be liable for indirect, incidental, or courier delays caused by unavoidable natural disasters, nationwide strikes, or incorrect address entries by the customer.
• For questions or dispute resolutions, contact our support team at ${email}.`,

    refundPolicy: `We strive to make every purchase at ${storeName} completely risk-free. If a replacement cannot be provided or an order is cancelled prior to shipment, our refund process is fast and transparent.

1. Refund Eligibility:
• Pre-paid orders cancelled by the customer prior to shipment dispatch.
• Ordered items that become unavailable or out of stock after payment.
• Approved returns where a 1-to-1 replacement is unavailable or cannot be fulfilled within a reasonable timeframe.
• Duplicate payment deductions or over-charged transactions.

2. Refund Timelines & Methods:
• Online Payments (bKash, Nagad, Rocket): Processed within 3 to 5 business days to the source account.
• Credit / Debit Cards: Processed within 5 to 7 business days depending on your bank.
• Cash on Delivery (COD): Issued directly via bKash or Nagad upon product verification.

3. Non-Refundable Situations:
• Deliberate package rejection upon courier arrival without any product defect or valid reason.
• Items damaged due to customer misuse, improper electrical connections, or missing original packaging.
• Delivery charges already incurred once an item has been successfully dispatched and delivered undamaged.

4. How to Claim a Refund:
• Contact our Support Desk via WhatsApp (${whatsapp}) or email (${email}) with your Order ID, proof of transaction, and preferred refund receiving number.`,
  };
}

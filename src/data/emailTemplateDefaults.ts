import { EmailBrandingSettings } from '../types';
import { buildSafeMailtoHref } from '../utils/contactMessageValidation';

export interface TemplateVariable {
  key: string;
  label: string;
  sample: string;
}

export interface EmailTemplateDefinition {
  key: string;
  name: string;
  category: 'customer' | 'admin';
  description: string;
  defaultSubject: string;
  defaultHeading?: string;
  defaultGreeting?: string;
  defaultBody: string;
  defaultButtonText?: string;
  defaultButtonUrl?: string;
  defaultFooterNote?: string;
  defaultAccentColor?: string;
  variables: TemplateVariable[];
}

export const EMAIL_TEMPLATE_DEFINITIONS: EmailTemplateDefinition[] = [
  // 1. Order Placed (Customer)
  {
    key: 'orderPlaced',
    name: 'Order Placed',
    category: 'customer',
    description: '(Customer)',
    defaultSubject: 'Order Received — #{orderId} | {storeName}',
    defaultHeading: 'Thank you for your order!',
    defaultGreeting: 'Dear {customerName},',
    defaultBody:
      'We have received your order #{orderId} and our team is already getting it ready. We will notify you once your package is on its way.',
    defaultButtonText: 'Track Your Order',
    defaultButtonUrl: '{trackingUrl}',
    defaultFooterNote: 'If you have any questions, reply to this email or contact {supportEmail}',
    defaultAccentColor: '#f15a24',
    variables: [
      { key: '{customerName}', label: 'Customer Name', sample: 'Tanvir Hossain' },
      { key: '{orderId}', label: 'Order ID', sample: 'UD-10842' },
      { key: '{totalAmount}', label: 'Total Amount', sample: '1,650' },
      { key: '{codAmount}', label: 'COD Amount', sample: '1,650' },
      {
        key: '{itemsList}',
        label: 'Items List',
        sample:
          '• 3D Crystal Night Light with Wooden Base (Moon Edition) (x1) - ৳1,350\n• Cute Flower 2-in-1 Mini Bag Sealer & Cutter (Rose Pink) (x1) - ৳290',
      },
      { key: '{shippingAddress}', label: 'Shipping Address', sample: 'Flat 4B, House 18, Road 11, Banani, Dhaka - 1213' },
      { key: '{paymentMethod}', label: 'Payment Method', sample: 'Cash on Delivery (COD)' },
      { key: '{trackingUrl}', label: 'Tracking URL', sample: 'https://uniqdrop.shop/tracking?query=UD-10842' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
      { key: '{supportEmail}', label: 'Support Email', sample: 'support@uniqdrop.shop' },
      { key: '{supportPhone}', label: 'Support Phone', sample: '+8801914575749' },
    ],
  },

  // 2. Order Confirmed (Customer)
  {
    key: 'orderConfirmation',
    name: 'Order Confirmed',
    category: 'customer',
    description: '(Customer)',
    defaultSubject: 'Order Confirmed #{orderId} – {storeName}',
    defaultHeading: 'Your Order is Confirmed!',
    defaultGreeting: 'Dear {customerName},',
    defaultBody:
      'Great news! Your order #{orderId} for ৳{totalAmount} has been verified and confirmed. Our team has prepared the items for courier pickup.',
    defaultButtonText: 'View Order Details',
    defaultButtonUrl: '{trackingUrl}',
    defaultFooterNote: 'Our courier partner will deliver your parcel within standard delivery schedule.',
    defaultAccentColor: '#2563eb',
    variables: [
      { key: '{customerName}', label: 'Customer Name', sample: 'Tanvir Hossain' },
      { key: '{orderId}', label: 'Order ID', sample: 'UD-10842' },
      { key: '{totalAmount}', label: 'Total Amount', sample: '1,650' },
      { key: '{codAmount}', label: 'COD Amount', sample: '1,650' },
      {
        key: '{itemsList}',
        label: 'Items List',
        sample:
          '• 3D Crystal Night Light with Wooden Base (Moon Edition) (x1) - ৳1,350\n• Cute Flower 2-in-1 Mini Bag Sealer & Cutter (Rose Pink) (x1) - ৳290',
      },
      { key: '{shippingAddress}', label: 'Shipping Address', sample: 'Flat 4B, House 18, Road 11, Banani, Dhaka - 1213' },
      { key: '{paymentMethod}', label: 'Payment Method', sample: 'Cash on Delivery (COD)' },
      { key: '{trackingUrl}', label: 'Tracking URL', sample: 'https://uniqdrop.shop/tracking?query=UD-10842' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
      { key: '{supportEmail}', label: 'Support Email', sample: 'support@uniqdrop.shop' },
      { key: '{supportPhone}', label: 'Support Phone', sample: '+8801914575749' },
    ],
  },

  // 3. Order Shipped (Customer)
  {
    key: 'orderShipped',
    name: 'Order Shipped',
    category: 'customer',
    description: '(Customer)',
    defaultSubject: 'Your Order #{orderId} is on the way! – {storeName}',
    defaultHeading: 'Your Order Has Been Dispatched!',
    defaultGreeting: 'Dear {customerName},',
    defaultBody:
      'Great news! Your package for order #{orderId} has been handed over to {courierName} for express delivery.\n\nTracking Code: {trackingCode}\nCOD Amount to Collect: ৳{totalAmount}.\n\nOur delivery partner will contact you upon arrival.',
    defaultButtonText: 'Track Your Parcel',
    defaultButtonUrl: '{trackingUrl}',
    defaultFooterNote: 'Please keep your phone reachable so the courier delivery hero can contact you.',
    defaultAccentColor: '#2563eb',
    variables: [
      { key: '{customerName}', label: 'Customer Name', sample: 'Tanvir Hossain' },
      { key: '{orderId}', label: 'Order ID', sample: 'UD-10842' },
      { key: '{totalAmount}', label: 'Total Amount', sample: '1,650' },
      { key: '{codAmount}', label: 'COD Amount', sample: '1,650' },
      { key: '{courierName}', label: 'Courier Name', sample: 'Steadfast Courier' },
      { key: '{trackingCode}', label: 'Tracking Code', sample: 'ST-892401' },
      { key: '{trackingUrl}', label: 'Tracking URL', sample: 'https://uniqdrop.shop/tracking?query=UD-10842' },
      {
        key: '{itemsList}',
        label: 'Items List',
        sample:
          '• 3D Crystal Night Light with Wooden Base (Moon Edition) (x1) - ৳1,350\n• Cute Flower 2-in-1 Mini Bag Sealer & Cutter (Rose Pink) (x1) - ৳290',
      },
      { key: '{shippingAddress}', label: 'Shipping Address', sample: 'Flat 4B, House 18, Road 11, Banani, Dhaka - 1213' },
      { key: '{paymentMethod}', label: 'Payment Method', sample: 'Cash on Delivery (COD)' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
      { key: '{supportEmail}', label: 'Support Email', sample: 'support@uniqdrop.shop' },
      { key: '{supportPhone}', label: 'Support Phone', sample: '+8801914575749' },
    ],
  },

  // 4. Order Delivered (Customer)
  {
    key: 'orderDelivered',
    name: 'Order Delivered',
    category: 'customer',
    description: '(Customer)',
    defaultSubject: 'Order #{orderId} Delivered – Thank You for Shopping With Us!',
    defaultHeading: 'Order Successfully Delivered!',
    defaultGreeting: 'Dear {customerName},',
    defaultBody:
      'Your parcel for order #{orderId} has been successfully delivered by {courierName}.\n\nWe hope you love your purchase! If you have any questions or require warranty assistance, please contact us anytime.',
    defaultButtonText: 'Track Your Order',
    defaultButtonUrl: '{trackingUrl}',
    defaultFooterNote: 'If you have not received your parcel or have any issue with the items, please contact {supportEmail}',
    defaultAccentColor: '#059669',
    variables: [
      { key: '{customerName}', label: 'Customer Name', sample: 'Tanvir Hossain' },
      { key: '{orderId}', label: 'Order ID', sample: 'UD-10842' },
      { key: '{totalAmount}', label: 'Total Amount', sample: '1,650' },
      { key: '{codAmount}', label: 'COD Amount', sample: '1,650' },
      { key: '{courierName}', label: 'Courier Name', sample: 'Steadfast Courier' },
      { key: '{trackingCode}', label: 'Tracking Code', sample: 'ST-892401' },
      { key: '{trackingUrl}', label: 'Tracking URL', sample: 'https://uniqdrop.shop/tracking?query=UD-10842' },
      {
        key: '{itemsList}',
        label: 'Items List',
        sample:
          '• 3D Crystal Night Light with Wooden Base (Moon Edition) (x1) - ৳1,350\n• Cute Flower 2-in-1 Mini Bag Sealer & Cutter (Rose Pink) (x1) - ৳290',
      },
      { key: '{shippingAddress}', label: 'Shipping Address', sample: 'Flat 4B, House 18, Road 11, Banani, Dhaka - 1213' },
      { key: '{paymentMethod}', label: 'Payment Method', sample: 'Cash on Delivery (COD)' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
      { key: '{supportEmail}', label: 'Support Email', sample: 'support@uniqdrop.shop' },
      { key: '{supportPhone}', label: 'Support Phone', sample: '+8801914575749' },
    ],
  },

  // 5. Order Cancelled (Customer)
  {
    key: 'orderCancelled',
    name: 'Order Cancelled',
    category: 'customer',
    description: '(Customer)',
    defaultSubject: 'Order Cancelled #{orderId} – {storeName}',
    defaultHeading: 'Your Order Has Been Cancelled',
    defaultGreeting: 'Dear {customerName},',
    defaultBody:
      'Your order #{orderId} has been cancelled. Reason: {reason}. If you made an advance online payment, our finance team will process your refund according to our policy.',
    defaultButtonText: 'Contact Customer Support',
    defaultButtonUrl: 'https://uniqdrop.shop',
    defaultFooterNote: 'If you believe this cancellation was made in error, please contact us immediately.',
    defaultAccentColor: '#dc2626',
    variables: [
      { key: '{customerName}', label: 'Customer Name', sample: 'Tanvir Hossain' },
      { key: '{orderId}', label: 'Order ID', sample: 'UD-10842' },
      { key: '{reason}', label: 'Cancellation Reason', sample: 'Customer requested cancellation prior to shipping' },
      { key: '{totalAmount}', label: 'Total Amount', sample: '1,650' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
      { key: '{supportEmail}', label: 'Support Email', sample: 'support@uniqdrop.shop' },
      { key: '{supportPhone}', label: 'Support Phone', sample: '+8801914575749' },
    ],
  },

  // 6. Payment Confirmed (Customer)
  {
    key: 'paymentReceived',
    name: 'Payment Confirmed',
    category: 'customer',
    description: '(Customer)',
    defaultSubject: 'Payment Confirmed — #{orderId} | {storeName}',
    defaultHeading: 'Payment Received Successfully!',
    defaultGreeting: 'Dear {customerName},',
    defaultBody:
      'We have successfully received and verified your payment of ৳{totalAmount} for order #{orderId}.\n\n• Transaction ID: {transactionId}\n• Payment Method: {paymentMethod}\n• Status: Verified & Confirmed\n\nYour order is now prioritized for express packing and will be dispatched promptly. Thank you for your payment and trust in {storeName}.',
    defaultButtonText: 'View Order Details',
    defaultButtonUrl: '{trackingUrl}',
    defaultFooterNote: 'If you have any questions regarding your payment, reply to this email or contact {supportEmail}',
    defaultAccentColor: '#059669',
    variables: [
      { key: '{customerName}', label: 'Customer Name', sample: 'Tanvir Hossain' },
      { key: '{orderId}', label: 'Order ID', sample: 'UD-10842' },
      { key: '{totalAmount}', label: 'Total Amount', sample: '1,650' },
      { key: '{codAmount}', label: 'COD Amount', sample: '1,650' },
      { key: '{paymentMethod}', label: 'Payment Method', sample: 'bKash Merchant Payment' },
      { key: '{transactionId}', label: 'Transaction ID', sample: 'BK94X8201LP' },
      { key: '{trackingUrl}', label: 'Tracking URL', sample: 'https://uniqdrop.shop/tracking?query=UD-10842' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
      { key: '{supportEmail}', label: 'Support Email', sample: 'support@uniqdrop.shop' },
      { key: '{supportPhone}', label: 'Support Phone', sample: '+8801914575749' },
    ],
  },

  // 7. Payment Failed / Action Required (Customer)
  {
    key: 'paymentFailed',
    name: 'Payment Failed',
    category: 'customer',
    description: '(Customer)',
    defaultSubject: 'Payment Unsuccessful for Order #{orderId} – Action Required',
    defaultHeading: 'Payment Verification Unsuccessful',
    defaultGreeting: 'Dear {customerName},',
    defaultBody:
      'We were unable to process your payment of ৳{totalAmount} for order #{orderId}.\n\nGateway Message: {reason}.\n\nYour cart items are temporarily reserved. You can retry paying online or switch your order to Cash on Delivery (COD) by contacting our customer support hotline.',
    defaultButtonText: 'Retry Payment',
    defaultButtonUrl: '{paymentUrl}',
    defaultFooterNote: 'Need assistance completing your order? Call our customer hotline at {supportPhone}',
    defaultAccentColor: '#dc2626',
    variables: [
      { key: '{customerName}', label: 'Customer Name', sample: 'Tanvir Hossain' },
      { key: '{orderId}', label: 'Order ID', sample: 'UD-10842' },
      { key: '{totalAmount}', label: 'Total Amount', sample: '1,650' },
      { key: '{codAmount}', label: 'COD Amount', sample: '1,650' },
      { key: '{reason}', label: 'Failure Reason', sample: 'Gateway timeout or transaction declined' },
      { key: '{paymentUrl}', label: 'Payment URL', sample: 'https://uniqdrop.shop/checkout?retry=UD-10842' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
      { key: '{supportEmail}', label: 'Support Email', sample: 'support@uniqdrop.shop' },
      { key: '{supportPhone}', label: 'Support Phone', sample: '+8801914575749' },
    ],
  },

  // 8. Password Reset (Customer)
  {
    key: 'passwordReset',
    name: 'Password Reset',
    category: 'customer',
    description: '(Customer)',
    defaultSubject: 'Reset Your Password – {storeName}',
    defaultHeading: 'Reset Your Customer Password',
    defaultGreeting: 'Hello {customerName},',
    defaultBody:
      'We received a request to reset the password for your {storeName} customer account. Click the secure button below to set a new password. This link is valid for {expiresIn}.',
    defaultButtonText: 'Reset Password',
    defaultButtonUrl: '{resetUrl}',
    defaultFooterNote: 'If you did not request this password reset, your account remains completely safe and you can ignore this email.',
    defaultAccentColor: '#7c3aed',
    variables: [
      { key: '{customerName}', label: 'Customer Name', sample: 'Tanvir Hossain' },
      { key: '{resetUrl}', label: 'Reset URL', sample: 'https://uniqdrop.shop/reset-password?token=a8f3b2c1e4d5' },
      { key: '{expiresIn}', label: 'Expiry Time', sample: '60 minutes' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
    ],
  },

  // 9. Verification OTP (Customer)
  {
    key: 'verificationOtp',
    name: 'Verification OTP',
    category: 'customer',
    description: '(Customer)',
    defaultSubject: 'Your Verification Code is {otpCode} – {storeName}',
    defaultHeading: 'One-Time Verification Code (OTP)',
    defaultGreeting: 'Hello {customerName},',
    defaultBody:
      'Your one-time verification code for {storeName} is: {otpCode}. This code is valid for {expiresIn}. For security reasons, please do not share this code with anyone.',
    defaultButtonText: 'Verify Account',
    defaultButtonUrl: 'https://uniqdrop.shop/account',
    defaultFooterNote: 'Security alert: UniqDrop representatives will never call or message to ask for your confidential code.',
    defaultAccentColor: '#059669',
    variables: [
      { key: '{customerName}', label: 'Customer Name', sample: 'Tanvir Hossain' },
      { key: '{otpCode}', label: 'OTP Code', sample: '639104' },
      { key: '{expiresIn}', label: 'Expiry Time', sample: '10 minutes' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
      { key: '{supportEmail}', label: 'Support Email', sample: 'support@uniqdrop.shop' },
    ],
  },

  // 10. New Registration (Customer)
  {
    key: 'welcome',
    name: 'New Registration',
    category: 'customer',
    description: '(Customer)',
    defaultSubject: 'Welcome to {storeName}! 🎉 Your account is ready',
    defaultHeading: 'Welcome to UniqDrop!',
    defaultGreeting: 'Hello {customerName},',
    defaultBody:
      'Welcome to {storeName}! Your account has been registered successfully with email {customerEmail}. Enjoy fast countrywide delivery, real-time parcel tracking, and priority customer care.',
    defaultButtonText: 'Explore Dashboard',
    defaultButtonUrl: '{loginUrl}',
    defaultFooterNote: 'Thank you for joining our community of smart online shoppers.',
    defaultAccentColor: '#2563eb',
    variables: [
      { key: '{customerName}', label: 'Customer Name', sample: 'Tanvir Hossain' },
      { key: '{customerEmail}', label: 'Customer Email', sample: 'tanvir.hossain@example.com' },
      { key: '{loginUrl}', label: 'Login URL', sample: 'https://uniqdrop.shop/account' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
    ],
  },

  // 11. New Order Alert (Admin)
  {
    key: 'adminNewOrder',
    name: 'New Order Alert',
    category: 'admin',
    description: '(Admin)',
    defaultSubject: '🔔 [New Order Alert] #{orderId} – ৳{totalAmount} from {customerName}',
    defaultHeading: 'New Customer Order Placed!',
    defaultGreeting: 'Store Administrator Alert,',
    defaultBody:
      'A new order #{orderId} has been placed on {storeName}! Customer: {customerName} ({customerPhone}). Total amount: ৳{totalAmount} via {paymentMethod}. Shipping to {shippingAddress}.',
    defaultButtonText: 'Open Admin Order',
    defaultButtonUrl: '{adminUrl}',
    defaultFooterNote: 'Automated administrative dispatch from UniqDrop Order Processing Core.',
    defaultAccentColor: '#0284c7',
    variables: [
      { key: '{orderId}', label: 'Order ID', sample: 'UD-10842' },
      { key: '{customerName}', label: 'Customer Name', sample: 'Tanvir Hossain' },
      { key: '{customerPhone}', label: 'Customer Phone', sample: '01914575749' },
      { key: '{totalAmount}', label: 'Total Amount', sample: '1,650' },
      { key: '{codAmount}', label: 'COD Amount', sample: '1,650' },
      { key: '{paymentMethod}', label: 'Payment Method', sample: 'Cash on Delivery (COD)' },
      { key: '{shippingAddress}', label: 'Shipping Address', sample: 'Flat 4B, House 18, Road 11, Banani, Dhaka - 1213' },
      {
        key: '{itemsList}',
        label: 'Items List',
        sample:
          '• 3D Crystal Night Light with Wooden Base (Moon Edition) (x1) - ৳1,350\n• Cute Flower 2-in-1 Mini Bag Sealer & Cutter (Rose Pink) (x1) - ৳290',
      },
      { key: '{adminUrl}', label: 'Admin URL', sample: 'https://uniqdrop.shop/uniqdrop-admin' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
    ],
  },

  // 12. Low Stock Alert (Admin)
  {
    key: 'adminLowStock',
    name: 'Low Stock Alert',
    category: 'admin',
    description: '(Admin)',
    defaultSubject: '⚠️ [Low Stock Alert] {productName} is running out of stock!',
    defaultHeading: 'Product Inventory Warning: Low Stock',
    defaultGreeting: 'Store Administrator Alert,',
    defaultBody:
      'The product "{productName}" has reached low stock level on {storeName}. Current stock remaining: {currentStock} units (Threshold: {minThreshold} units). Please restock soon.',
    defaultButtonText: 'Restock Inventory',
    defaultButtonUrl: '{adminUrl}',
    defaultFooterNote: 'Alert generated automatically based on your inventory minimum safety thresholds.',
    defaultAccentColor: '#d97706',
    variables: [
      { key: '{productName}', label: 'Product Name', sample: '3D Crystal Night Light with Wooden Base (Moon Edition)' },
      { key: '{currentStock}', label: 'Current Stock', sample: '2' },
      { key: '{minThreshold}', label: 'Threshold', sample: '5' },
      { key: '{adminUrl}', label: 'Admin URL', sample: 'https://uniqdrop.shop/uniqdrop-admin' },
      { key: '{time}', label: 'Timestamp', sample: 'Nov 15, 2026, 08:30 PM' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
    ],
  },

  // 13. Contact Message (Admin)
  {
    key: 'adminContactMessage',
    name: 'Contact Message',
    category: 'admin',
    description: '(Admin)',
    defaultSubject: '💬 [Customer Inquiry] {subject} – from {customerName}',
    defaultHeading: 'New Customer Support Message',
    defaultGreeting: 'Store Administrator Alert,',
    defaultBody:
      'You have received a new customer inquiry from the storefront Contact Us page. The sender information and inquiry message are detailed below:\n\nYou can review this message in your Admin Inbox or reply directly to the customer by replying to this email.',
    defaultButtonText: 'Open Admin Inbox',
    defaultButtonUrl: '{adminUrl}',
    defaultFooterNote: 'Automated administrative dispatch from UniqDrop Customer Support Core.',
    defaultAccentColor: '#2563eb',
    variables: [
      { key: '{customerName}', label: 'Customer Name', sample: 'Rahim Ahmed' },
      { key: '{customerEmail}', label: 'Customer Email', sample: 'rahim.ahmed@gmail.com' },
      { key: '{customerPhone}', label: 'Customer Phone', sample: '01819283746' },
      { key: '{subject}', label: 'Subject', sample: 'Product Availability & Bulk Discount Inquiry' },
      {
        key: '{message}',
        label: 'Message',
        sample:
          'Hello UniqDrop team, I would like to know if the 3D Crystal Night Light is available for bulk purchase (around 20 units) for an upcoming corporate event. Do you offer corporate pricing? Looking forward to your response.',
      },
      { key: '{time}', label: 'Timestamp', sample: 'Nov 17, 2026, 12:30 AM' },
      { key: '{adminUrl}', label: 'Admin URL', sample: 'https://uniqdrop.shop/uniqdrop-admin/inbox' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
      { key: '{supportEmail}', label: 'Support Email', sample: 'support@uniqdrop.shop' },
    ],
  },

  // 14. Review Request (Customer)
  {
    key: 'reviewRequest',
    name: 'Review Request',
    category: 'customer',
    description: '(Customer)',
    defaultSubject: 'How was your recent purchase #{orderId}? We value your feedback!',
    defaultHeading: 'We Value Your Feedback!',
    defaultGreeting: 'Dear {customerName},',
    defaultBody:
      'Thank you for your recent purchase from {storeName}!\n\nWe take great pride in delivering top-quality products. Would you take a moment to leave an honest review for {productName}?\n\nYour feedback helps us continuously improve.',
    defaultButtonText: 'Write a Review',
    defaultButtonUrl: '{reviewUrl}',
    defaultFooterNote: 'Thank you for being a valued part of the UniqDrop community.',
    defaultAccentColor: '#f59e0b',
    variables: [
      { key: '{customerName}', label: 'Customer Name', sample: 'Tanvir Hossain' },
      { key: '{orderId}', label: 'Order ID', sample: 'UD-10842' },
      { key: '{productName}', label: 'Product Name', sample: '3D Crystal Night Light with Wooden Base' },
      { key: '{reviewUrl}', label: 'Review URL', sample: 'https://uniqdrop.shop/product/3d-crystal-night-light#reviews' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
      { key: '{supportEmail}', label: 'Support Email', sample: 'support@uniqdrop.shop' },
    ],
  },

  // 15. Abandoned Cart Reminder (Customer)
  {
    key: 'abandonedCart',
    name: 'Abandoned Cart Reminder',
    category: 'customer',
    description: '(Customer)',
    defaultSubject: 'Did you leave something behind at {storeName}?',
    defaultHeading: 'Your Cart is Waiting for You!',
    defaultGreeting: 'Hello {customerName},',
    defaultBody:
      'We noticed you left items in your shopping cart. Complete your order now and enjoy express nationwide delivery right to your doorstep!\n\nResume your order here:\n{cartUrl}',
    defaultButtonText: 'Complete Your Order',
    defaultButtonUrl: '{cartUrl}',
    defaultFooterNote: 'Limited quantities available. Grab your favorite items before they sell out.',
    defaultAccentColor: '#8b5cf6',
    variables: [
      { key: '{customerName}', label: 'Customer Name', sample: 'Tanvir Hossain' },
      { key: '{cartUrl}', label: 'Cart URL', sample: 'https://uniqdrop.shop/checkout' },
      { key: '{storeName}', label: 'Store Name', sample: 'UniqDrop' },
      { key: '{supportEmail}', label: 'Support Email', sample: 'support@uniqdrop.shop' },
      { key: '{supportPhone}', label: 'Support Phone', sample: '+8801914575749' },
    ],
  },
];

export function compileTemplateText(
  text: string,
  variables: Record<string, string | number>
): string {
  if (!text) return '';
  let result = text;
  for (const [key, val] of Object.entries(variables)) {
    const placeholder = key.startsWith('{') ? key : `{${key}}`;
    result = result.split(placeholder).join(String(val ?? ''));
  }
  // Auto-support codAmount / cod_amount aliases if referenced in text
  if (result.includes('{codAmount}') || result.includes('{cod_amount}')) {
    const codVal = String(
      variables['codAmount'] ??
      variables['cod_amount'] ??
      variables['totalAmount'] ??
      variables['total_amount'] ??
      variables['amount'] ??
      '1,650'
    );
    result = result.split('{codAmount}').join(codVal).split('{cod_amount}').join(codVal);
  }
  // Auto-support reviewUrl / review_url / reviewLink / review_link
  if (result.includes('{reviewUrl}') || result.includes('{review_url}') || result.includes('{reviewLink}') || result.includes('{review_link}')) {
    const rawProd = String(variables['productSlug'] || variables['product_slug'] || variables['productName'] || variables['product_name'] || '');
    const cleanSlug = rawProd
      ? rawProd.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      : '3d-crystal-night-light';
    const revVal = String(
      variables['reviewUrl'] ??
      variables['review_url'] ??
      variables['reviewLink'] ??
      variables['review_link'] ??
      `https://uniqdrop.shop/product/${cleanSlug}#reviews`
    );
    result = result
      .split('{reviewUrl}').join(revVal)
      .split('{review_url}').join(revVal)
      .split('{reviewLink}').join(revVal)
      .split('{review_link}').join(revVal);
  }
  // Auto-support cartUrl / cart_url / checkoutUrl / checkout_url / cartLink / cart_link
  if (
    result.includes('{cartUrl}') ||
    result.includes('{cart_url}') ||
    result.includes('{checkoutUrl}') ||
    result.includes('{checkout_url}') ||
    result.includes('{cartLink}') ||
    result.includes('{cart_link}') ||
    result.includes('{checkoutLink}') ||
    result.includes('{checkout_link}')
  ) {
    const cartVal = String(
      variables['cartUrl'] ||
      variables['cart_url'] ||
      variables['checkoutUrl'] ||
      variables['checkout_url'] ||
      variables['cartLink'] ||
      variables['cart_link'] ||
      variables['checkoutLink'] ||
      variables['checkout_link'] ||
      'https://uniqdrop.shop/checkout'
    );
    result = result
      .split('{cartUrl}').join(cartVal)
      .split('{cart_url}').join(cartVal)
      .split('{checkoutUrl}').join(cartVal)
      .split('{checkout_url}').join(cartVal)
      .split('{cartLink}').join(cartVal)
      .split('{cart_link}').join(cartVal)
      .split('{checkoutLink}').join(cartVal)
      .split('{checkout_link}').join(cartVal);
  }
  return result;
}

export function getTemplateMockVariables(def: EmailTemplateDefinition): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const v of def.variables) {
    const rawKey = v.key.replace(/[{}]/g, '');
    vars[rawKey] = v.sample;
  }
  // Common aliases (support both camelCase and snake_case)
  if (vars['customerName'] && !vars['customer_name']) vars['customer_name'] = vars['customerName'];
  if (vars['customer_name'] && !vars['customerName']) vars['customerName'] = vars['customer_name'];
  if (vars['orderId']) {
    vars['order_id'] = vars['orderId'];
    vars['order_number'] = vars['orderId'];
    vars['orderNumber'] = vars['orderId'];
  }
  if (vars['totalAmount']) {
    vars['total_amount'] = vars['totalAmount'];
    vars['total'] = vars['totalAmount'];
    vars['order_total'] = vars['totalAmount'];
    vars['amount'] = vars['totalAmount'];
    if (!vars['codAmount']) vars['codAmount'] = vars['totalAmount'];
    if (!vars['cod_amount']) vars['cod_amount'] = vars['totalAmount'];
  }
  if (vars['amount'] && !vars['totalAmount']) {
    vars['totalAmount'] = vars['amount'];
    vars['total_amount'] = vars['amount'];
    vars['total'] = vars['amount'];
  }
  if (vars['codAmount']) {
    vars['cod_amount'] = vars['codAmount'];
    if (!vars['totalAmount']) vars['totalAmount'] = vars['codAmount'];
  }
  if (!vars['codAmount']) {
    vars['codAmount'] = '1,650';
    vars['cod_amount'] = '1,650';
  }
  if (vars['transactionId']) {
    vars['transaction_id'] = vars['transactionId'];
    vars['trx_id'] = vars['transactionId'];
    vars['trxId'] = vars['transactionId'];
  }
  if (vars['trackingUrl']) {
    vars['tracking_url'] = vars['trackingUrl'];
    vars['tracking_link'] = vars['trackingUrl'];
    vars['order_tracking_url'] = vars['trackingUrl'];
  }
  if (vars['storeName']) {
    vars['store_name'] = vars['storeName'];
    vars['site_name'] = vars['storeName'];
  }
  if (vars['supportEmail']) {
    vars['support_email'] = vars['supportEmail'];
  }
  if (vars['supportPhone']) {
    vars['support_phone'] = vars['supportPhone'];
  }
  if (vars['shippingAddress']) {
    vars['shipping_address'] = vars['shippingAddress'];
    vars['delivery_address'] = vars['shippingAddress'];
  }
  if (vars['paymentMethod']) {
    vars['payment_method'] = vars['paymentMethod'];
  }
  if (vars['otpCode']) {
    vars['otp_code'] = vars['otpCode'];
    vars['code'] = vars['otpCode'];
  }
  if (vars['courierName']) {
    vars['courier_name'] = vars['courierName'];
  }
  if (vars['trackingCode']) {
    vars['tracking_code'] = vars['trackingCode'];
    vars['consignment_id'] = vars['trackingCode'];
  }
  if (vars['productName']) {
    vars['product_name'] = vars['productName'];
  }
  if (vars['reviewUrl']) {
    vars['review_url'] = vars['reviewUrl'];
    vars['reviewLink'] = vars['reviewUrl'];
    vars['review_link'] = vars['reviewUrl'];
  } else {
    vars['reviewUrl'] = 'https://uniqdrop.shop/product/3d-crystal-night-light#reviews';
    vars['review_url'] = vars['reviewUrl'];
    vars['reviewLink'] = vars['reviewUrl'];
    vars['review_link'] = vars['reviewUrl'];
  }
  if (vars['paymentUrl']) {
    vars['payment_url'] = vars['paymentUrl'];
  }
  if (vars['cartUrl']) {
    vars['cart_url'] = vars['cartUrl'];
    vars['checkoutUrl'] = vars['cartUrl'];
    vars['checkout_url'] = vars['cartUrl'];
    vars['cartLink'] = vars['cartUrl'];
    vars['cart_link'] = vars['cartUrl'];
  } else {
    vars['cartUrl'] = 'https://uniqdrop.shop/checkout';
    vars['cart_url'] = 'https://uniqdrop.shop/checkout';
    vars['checkoutUrl'] = 'https://uniqdrop.shop/checkout';
    vars['checkout_url'] = 'https://uniqdrop.shop/checkout';
    vars['cartLink'] = 'https://uniqdrop.shop/checkout';
    vars['cart_link'] = 'https://uniqdrop.shop/checkout';
  }
  if (vars['reason']) {
    vars['cancellation_reason'] = vars['reason'];
    vars['failure_reason'] = vars['reason'];
  }
  if (vars['resetUrl']) {
    vars['reset_url'] = vars['resetUrl'];
    vars['reset_link'] = vars['resetUrl'];
  }
  if (vars['expiresIn']) {
    vars['expires_in'] = vars['expiresIn'];
  }
  if (vars['adminUrl']) {
    vars['admin_url'] = vars['adminUrl'];
  }
  return vars;
}

export const DEFAULT_EMAIL_TEMPLATES_MAP: Record<
  string,
  {
    subject: string;
    heading: string;
    greeting: string;
    body: string;
    buttonText: string;
    buttonUrl: string;
    footerNote: string;
    accentColor: string;
    enabled: boolean;
  }
> = EMAIL_TEMPLATE_DEFINITIONS.reduce((acc, def) => {
  acc[def.key] = {
    subject: def.defaultSubject,
    heading: def.defaultHeading || '',
    greeting: def.defaultGreeting || '',
    body: def.defaultBody,
    buttonText: def.defaultButtonText || '',
    buttonUrl: def.defaultButtonUrl || '',
    footerNote: def.defaultFooterNote || '',
    accentColor: def.defaultAccentColor || '#f15a24',
    enabled: true,
  };
  return acc;
}, {} as Record<string, any>);

export const DEFAULT_EMAIL_BRANDING: EmailBrandingSettings = {
  logoUrl: '',
  brandColor: '#2563eb', // Royal Blue
  storeName: 'UniqDrop',
  footerText: '',
  footerAddress: '',
  supportEmail: '',
  supportPhone: '',
  socialLinks: {
    facebook: '',
    instagram: '',
    whatsapp: '',
    youtube: '',
    tiktok: '',
  },
};

export interface EmailOrderItem {
  productName?: string;
  name?: string;
  title?: string;
  quantity: number;
  price: number;
  selectedColor?: string;
  selectedSize?: string;
  selectedVariation?: string;
  selectedVariant?: { name?: string };
}

export function escapeEmailHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeEmailHref(rawUrl?: string, fallback = '#'): string {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return fallback;
  // AUD-15: Reject protocol-relative URLs (//evil.com) and control characters
  if (/[\u0000-\u001f\u007f]/.test(trimmed) || trimmed.startsWith('//')) {
    return fallback;
  }
  if (/^(https?:\/\/|mailto:|\/(?!\/))/i.test(trimmed)) {
    return escapeEmailHtml(trimmed);
  }
  return fallback;
}

export function sanitizeEmailColor(rawColor?: string, fallback = '#2563eb'): string {
  const trimmed = String(rawColor ?? '').trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export interface EmailRenderOptions {
  title?: string;
  subtitle?: string;
  heading?: string;
  greeting?: string;
  bodyText: string;
  accentColor?: string;
  branding?: Partial<EmailBrandingSettings>;
  ctaText?: string;
  ctaUrl?: string;
  footerNote?: string;
  additionalContentHtml?: string;
  templateKey?: string;
  variables?: Record<string, any>;
  orderId?: string;
  totalAmount?: string | number;
  items?: EmailOrderItem[];
  itemsList?: string;
  subtotal?: number;
  deliveryFee?: number;
  deliveryLocation?: string;
  discountAmount?: number;
  customerName?: string;
  customerPhone?: string;
  shippingAddress?: string;
  paymentMethod?: string;
  courierName?: string;
  trackingCode?: string;
  trackingUrl?: string;
  transactionId?: string;
  otpCode?: string;
  productName?: string;
  reviewUrl?: string;
  reason?: string;
  currentStock?: string | number;
  minThreshold?: string | number;
}

export function parseItemsListStringToItems(str: string): EmailOrderItem[] {
  if (!str || !str.trim()) return [];
  const lines = str.split('\n').map((l) => l.trim()).filter(Boolean);
  const parsedItems: EmailOrderItem[] = [];

  for (const line of lines) {
    const clean = line.replace(/^[•\-\*\s]+/, '').trim();
    if (!clean) continue;

    let namePart = clean;
    let price = 0;
    let quantity = 1;
    let variant = '';

    // Extract price at end: e.g. " - ৳599" or " - ৳ 1,650" or " ৳599" or " - 599"
    const priceMatch = namePart.match(/[-–—]?\s*[৳Tk.]*\s*([\d,]+)\s*(?:BDT|tk|৳)?\s*$/i);
    if (priceMatch && priceMatch.index !== undefined) {
      price = Number(priceMatch[1].replace(/,/g, '')) || 0;
      namePart = namePart.slice(0, priceMatch.index).trim();
      namePart = namePart.replace(/[-–—]\s*$/, '').trim();
    }

    // Extract quantity: e.g. "(x1)" or "x2" or "(x 2)"
    const qtyMatch = namePart.match(/\((?:x|qty:?\s*)?(\d+)\s*(?:pcs)?\)/i) || namePart.match(/x\s*(\d+)$/i);
    if (qtyMatch) {
      quantity = Number(qtyMatch[1]) || 1;
      namePart = namePart.replace(qtyMatch[0], '').trim();
    }

    // Extract variant from parentheses: e.g. "(Moon Edition)" or "(Rose Pink)"
    const variantMatch = namePart.match(/\(([^)]+)\)$/);
    if (variantMatch) {
      variant = variantMatch[1].trim();
      namePart = namePart.replace(variantMatch[0], '').trim();
    }

    parsedItems.push({
      productName: namePart || 'Product Item',
      selectedVariation: variant ? (variant.toLowerCase().includes('edition') || variant.toLowerCase().includes('color') ? variant : `Edition: ${variant}`) : undefined,
      quantity,
      price: price > 0 ? (quantity > 0 ? Math.round(price / quantity) : price) : 0,
    });
  }

  return parsedItems;
}

// Shared cross-client email font stack:
// - Loads 'Inter' & 'Noto Sans Bengali' on Apple Mail / iOS / Thunderbird / modern clients (100% match with Admin Preview)
// - Falls back to 'Roboto' BEFORE 'Segoe UI' so Gmail Web & Android render Gmail's native crisp Roboto (400/500/700)
//   instead of Windows Segoe UI (which lacks 500 and maps heavy weights to Segoe UI Black)
export const EMAIL_FONT_STACK =
  "'Inter', 'Roboto', 'Noto Sans Bengali', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

export function buildEmailContextualDetailsHtml(options: EmailRenderOptions, accentColor: string): string {
  const tplKey = options.templateKey || '';
  const vars = options.variables || {};

  const orderId = options.orderId || vars['orderId'] || vars['order_id'] || vars['order_number'] || '';
  const totalAmount = options.totalAmount || vars['totalAmount'] || vars['total_amount'] || vars['total'] || '';
  const customerName = options.customerName || vars['customerName'] || vars['customer_name'] || '';
  const customerPhone = options.customerPhone || vars['customerPhone'] || vars['customer_phone'] || '';
  const shippingAddress = options.shippingAddress || vars['shippingAddress'] || vars['shipping_address'] || vars['delivery_address'] || '';
  const paymentMethod = options.paymentMethod || vars['paymentMethod'] || vars['payment_method'] || '';
  const courierName = options.courierName || vars['courierName'] || vars['courier_name'] || '';
  const trackingCode = options.trackingCode || vars['trackingCode'] || vars['tracking_code'] || vars['consignment_id'] || '';
  const transactionId = options.transactionId || vars['transactionId'] || vars['transaction_id'] || vars['trxId'] || '';
  const otpCode = options.otpCode || vars['otpCode'] || vars['otp_code'] || vars['code'] || '';
  const productName = options.productName || vars['productName'] || vars['product_name'] || '';
  const reason = options.reason || vars['reason'] || vars['cancellation_reason'] || vars['failure_reason'] || '';
  const currentStock = options.currentStock ?? vars['currentStock'] ?? vars['current_stock'] ?? '2';
  const minThreshold = options.minThreshold ?? vars['minThreshold'] ?? vars['min_threshold'] ?? '5';

  // Order Placed and Order Confirmed templates render Order Number Box, Items Table, Financial Breakdown, and Customer Address
  const isOrderPlacedOrConfirmedTemplate = [
    'orderPlaced',
    'orderConfirmation',
    'orderConfirmed',
    'adminNewOrder',
  ].includes(tplKey);

  if (isOrderPlacedOrConfirmedTemplate) {
    const cleanOrderId = escapeEmailHtml((orderId || 'UD-10842').replace(/^#/, ''));
    const cleanTotal = totalAmount ? String(totalAmount).replace(/[৳,]/g, '').trim() : '1,650';
    const formattedTotal = escapeEmailHtml(Number(cleanTotal) ? Number(cleanTotal).toLocaleString() : (totalAmount || '1,650'));

    // A. Order Number & Total Amount Highlight Box (1:1 matched with Admin Preview)
    const summaryBoxHtml = `
      <div class="ud-box" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px 16px; margin: 16px 0 14px 0; font-family: ${EMAIL_FONT_STACK};">
        <table style="width: 100%; border-collapse: collapse; font-family: ${EMAIL_FONT_STACK};">
          <tr>
            <td style="vertical-align: middle; font-family: ${EMAIL_FONT_STACK};">
              <span style="display: block; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #94a3b8; margin-bottom: 4px; font-family: ${EMAIL_FONT_STACK};">ORDER NUMBER</span>
              <span class="ud-summary-val" style="font-size: 21px; font-weight: 700; letter-spacing: -0.3px; color: ${accentColor}; font-family: ${EMAIL_FONT_STACK};">${cleanOrderId}</span>
            </td>
            <td style="vertical-align: middle; text-align: right; font-family: ${EMAIL_FONT_STACK};">
              <span style="display: block; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #94a3b8; margin-bottom: 4px; font-family: ${EMAIL_FONT_STACK};">TOTAL AMOUNT</span>
              <span class="ud-summary-val" style="font-size: 21px; font-weight: 700; letter-spacing: -0.3px; color: ${accentColor}; font-family: ${EMAIL_FONT_STACK};">৳${formattedTotal}</span>
            </td>
          </tr>
        </table>
      </div>
    `;

    // B. Ordered Items Table & Financial Breakdown (Matching Image 1)
    const defaultSampleItems: EmailOrderItem[] = [
      {
        productName: '3D Crystal Night Light with Wooden Base',
        selectedVariation: 'Edition: Moon • Warm Glow LED',
        quantity: 1,
        price: 1350,
      },
      {
        productName: 'Cute Flower 2-in-1 Mini Bag Sealer & Cutter',
        selectedVariation: 'Color: Rose Pink',
        quantity: 1,
        price: 290,
      },
    ];

    const itemsListStr = options.itemsList || vars['itemsList'] || '';
    let effectiveItems = options.items && options.items.length > 0 ? options.items : [];
    if (effectiveItems.length === 0 && itemsListStr) {
      const parsed = parseItemsListStringToItems(itemsListStr);
      if (parsed.length > 0) {
        effectiveItems = parsed;
      }
    }
    if (effectiveItems.length === 0) {
      effectiveItems = defaultSampleItems;
    }

    const rows = effectiveItems
      .map((it) => {
        const itName = escapeEmailHtml(it.productName || it.name || it.title || 'Product');
        const itVariant = escapeEmailHtml([it.selectedColor, it.selectedSize, it.selectedVariation, it.selectedVariant?.name].filter(Boolean).join(' • '));
        const itQty = Math.max(1, Number(it.quantity) || 1);
        const itTotal = ((Number(it.price) || 0) * itQty).toLocaleString();
        return `
          <tr>
            <td class="ud-table-td-left" style="padding: 11px 8px 11px 10px; vertical-align: top; border-bottom: 1px solid #f1f5f9; border-top: none; border-left: none; border-right: none; font-family: ${EMAIL_FONT_STACK};">
              <div style="font-weight: 600; font-size: 13px; color: #0f172a; line-height: 1.4; font-family: ${EMAIL_FONT_STACK};">${itName}</div>
              ${itVariant ? `<div style="font-size: 11px; font-weight: 400; color: #94a3b8; margin-top: 3px; font-family: ${EMAIL_FONT_STACK};">${itVariant}</div>` : ''}
            </td>
            <td class="ud-table-td-mid" style="padding: 11px 4px; text-align: center; vertical-align: top; font-size: 13px; color: #334155; font-weight: 500; width: 42px; border-bottom: 1px solid #f1f5f9; border-top: none; border-left: none; border-right: none; font-family: ${EMAIL_FONT_STACK};">
              ${itQty}
            </td>
            <td class="ud-table-td-right" style="padding: 11px 10px 11px 4px; text-align: right; vertical-align: top; font-size: 13px; font-weight: 600; color: #0f172a; width: 72px; white-space: nowrap; border-bottom: 1px solid #f1f5f9; border-top: none; border-left: none; border-right: none; font-family: ${EMAIL_FONT_STACK};">
              ৳${itTotal}
            </td>
          </tr>
        `;
      })
      .join('');

    const isSampleData = effectiveItems === defaultSampleItems;
    let calculatedSubtotal = 0;
    effectiveItems.forEach((it) => {
      calculatedSubtotal += (Number(it.price) || 0) * (Number(it.quantity) || 1);
    });

    const subtotal = options.subtotal ?? (isSampleData ? 1640 : (calculatedSubtotal || Number(cleanTotal) || 1650));
    const deliveryFee = options.deliveryFee ?? (isSampleData ? 60 : 0);
    const deliveryLoc = options.deliveryLocation || (isSampleData ? 'Inside Dhaka' : '');
    const deliveryFeeLabel = deliveryLoc ? `Delivery Fee (${escapeEmailHtml(deliveryLoc)}):` : 'Delivery Fee:';
    const discountAmount = options.discountAmount ?? (isSampleData ? 50 : 0);
    const displayGrandTotal = formattedTotal || (subtotal + deliveryFee - discountAmount).toLocaleString();

    const itemsTableHtml = `
      <div style="margin: 14px 0; font-family: ${EMAIL_FONT_STACK};">
        <!-- Table Header Pill with Light Background and No Bottom Line -->
        <table style="width: 100%; border-collapse: separate; border-spacing: 0; margin: 12px 0 6px 0; font-family: ${EMAIL_FONT_STACK};">
          <thead>
            <tr>
              <th class="ud-table-th-left" style="background-color: #f8fafc; border-top-left-radius: 10px; border-bottom-left-radius: 10px; padding: 9px 10px; text-align: left; font-size: 12px; font-weight: 700; color: #475569; border: none; letter-spacing: 0.2px; font-family: ${EMAIL_FONT_STACK};">Item</th>
              <th class="ud-table-th-mid" style="background-color: #f8fafc; padding: 9px 4px; text-align: center; font-size: 12px; font-weight: 700; color: #475569; width: 42px; border: none; letter-spacing: 0.2px; font-family: ${EMAIL_FONT_STACK};">Qty</th>
              <th class="ud-table-th-right" style="background-color: #f8fafc; border-top-right-radius: 10px; border-bottom-right-radius: 10px; padding: 9px 10px; text-align: right; font-size: 12px; font-weight: 700; color: #475569; width: 72px; border: none; letter-spacing: 0.2px; font-family: ${EMAIL_FONT_STACK};">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr><td colspan="3" style="height: 4px; padding: 0; border: none;"></td></tr>
            ${rows}
          </tbody>
        </table>

        <!-- Financial Breakdown (1:1 matched with Admin Preview) -->
        <div class="ud-breakdown-wrap" style="padding: 10px 10px 4px 10px; text-align: right; font-family: ${EMAIL_FONT_STACK};">
          <table style="width: 100%; border-collapse: collapse; font-size: 12px; font-family: ${EMAIL_FONT_STACK};">
            <tr>
              <td style="padding: 4px 0; color: #64748b; font-weight: 400; text-align: right; font-family: ${EMAIL_FONT_STACK};">Subtotal:</td>
              <td style="padding: 4px 0 4px 12px; text-align: right; font-weight: 500; color: #0f172a; width: 82px; white-space: nowrap; font-family: ${EMAIL_FONT_STACK};">৳${subtotal.toLocaleString()}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b; font-weight: 400; text-align: right; font-family: ${EMAIL_FONT_STACK};">${deliveryFeeLabel}</td>
              <td style="padding: 4px 0 4px 12px; text-align: right; font-weight: 500; color: #0f172a; white-space: nowrap; font-family: ${EMAIL_FONT_STACK};">৳${deliveryFee.toLocaleString()}</td>
            </tr>
            ${discountAmount > 0
        ? `<tr>
                    <td style="padding: 4px 0; color: #059669; font-weight: 400; text-align: right; font-family: ${EMAIL_FONT_STACK};">Special Discount:</td>
                    <td style="padding: 4px 0 4px 12px; text-align: right; font-weight: 500; color: #059669; white-space: nowrap; font-family: ${EMAIL_FONT_STACK};">-৳${discountAmount.toLocaleString()}</td>
                  </tr>`
        : ''
      }
          </table>
        </div>

        <!-- Grand Total with Accent Line (1:1 matched with Admin Preview) -->
        <div class="ud-grand-total" style="border-top: 2px solid ${accentColor}; padding: 11px 10px; margin-top: 6px; font-family: ${EMAIL_FONT_STACK};">
          <table style="width: 100%; border-collapse: collapse; font-family: ${EMAIL_FONT_STACK};">
            <tr>
              <td style="font-size: 14px; font-weight: 700; color: #0f172a; text-align: left; font-family: ${EMAIL_FONT_STACK};">Grand Total:</td>
              <td style="text-align: right; font-size: 18px; font-weight: 700; letter-spacing: -0.2px; color: ${accentColor}; white-space: nowrap; font-family: ${EMAIL_FONT_STACK};">৳${displayGrandTotal}</td>
            </tr>
          </table>
        </div>
      </div>
    `;

    // C. Customer & Shipping Summary Box
    const cleanCustomer = escapeEmailHtml(customerName || 'Tanvir Hossain');
    const cleanPhone = escapeEmailHtml(customerPhone || '01914575749');
    const cleanAddress = escapeEmailHtml(shippingAddress || 'Flat 4B, House 18, Road 11, Banani, Dhaka - 1213');
    const cleanPayment = escapeEmailHtml(paymentMethod || 'Cash on Delivery (COD)');

    const customerSummaryHtml = `
      <div class="ud-box" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px; margin: 14px 0; font-size: 12px; line-height: 1.6; font-family: ${EMAIL_FONT_STACK};">
        <table style="width: 100%; border-collapse: collapse; font-family: ${EMAIL_FONT_STACK};">
          <tr>
            <td class="ud-customer-label" style="color: #64748b; font-weight: 500; width: 86px; padding: 3px 0; vertical-align: top; font-family: ${EMAIL_FONT_STACK};">Customer:</td>
            <td style="color: #0f172a; font-weight: 600; padding: 3px 0; font-family: ${EMAIL_FONT_STACK};">${cleanCustomer} (${cleanPhone})</td>
          </tr>
          <tr>
            <td class="ud-customer-label" style="color: #64748b; font-weight: 500; padding: 3px 0; vertical-align: top; font-family: ${EMAIL_FONT_STACK};">Shipping To:</td>
            <td style="color: #334155; font-weight: 400; padding: 3px 0; font-family: ${EMAIL_FONT_STACK};">${cleanAddress}</td>
          </tr>
          <tr>
            <td class="ud-customer-label" style="color: #64748b; font-weight: 500; padding: 3px 0; vertical-align: top; font-family: ${EMAIL_FONT_STACK};">Payment:</td>
            <td style="color: #0f172a; font-weight: 600; padding: 3px 0; font-family: ${EMAIL_FONT_STACK};">${cleanPayment}</td>
          </tr>
        </table>
      </div>
    `;

    return summaryBoxHtml + itemsTableHtml + customerSummaryHtml;
  }

  // 2. VERIFICATION OTP (Only renders the security OTP code)
  if (tplKey === 'verificationOtp' || Boolean(otpCode && tplKey === 'verificationOtp')) {
    const cleanOtp = escapeEmailHtml(otpCode || '639 104');
    return `
      <div class="ud-otp-wrap" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 18px 16px; text-align: center; margin: 18px 0; font-family: ${EMAIL_FONT_STACK};">
        <span style="display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: #64748b; margin-bottom: 10px; font-family: ${EMAIL_FONT_STACK};">SECURITY VERIFICATION CODE</span>
        <div class="ud-otp-code" style="display: inline-block; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 10px 22px; font-size: 26px; font-weight: 700; letter-spacing: 6px; color: ${accentColor}; font-family: ${EMAIL_FONT_STACK}; box-shadow: 0 2px 8px rgba(0,0,0,0.04);">
          ${cleanOtp}
        </div>
        <p style="margin: 12px 0 0 0; font-size: 11px; font-weight: 400; color: #64748b; font-family: ${EMAIL_FONT_STACK};">
          This code is valid for 10 minutes. For your security, never share this code with anyone.
        </p>
      </div>
    `;
  }

  // 3. CONTACT INQUIRY / CUSTOMER SUPPORT MESSAGE (Admin Alert)
  if (tplKey === 'adminContactMessage') {
    const rawSenderEmail = String(vars['customerEmail'] || vars['email'] || '');
    const senderName = escapeEmailHtml(customerName || vars['customerName'] || vars['name'] || 'Customer');
    const senderEmail = escapeEmailHtml(rawSenderEmail);
    const safeMailtoHref = buildSafeMailtoHref(rawSenderEmail);
    const senderPhone = escapeEmailHtml(customerPhone || vars['customerPhone'] || vars['phone'] || '');
    const msgSubject = escapeEmailHtml(vars['subject'] || 'Support Inquiry');
    const submittedTime = escapeEmailHtml(vars['time'] || vars['timestamp'] || new Date().toLocaleString('en-US', { timeZone: 'Asia/Dhaka' }));
    const customerMsg = escapeEmailHtml(
      vars['message'] ||
      vars['customerMessage'] ||
      'Hello UniqDrop team, I would like to know if the 3D Crystal Night Light is available for bulk purchase (around 20 units) for an upcoming corporate event. Do you offer corporate pricing? Looking forward to your response.'
    );

    return `
      <!-- Single Modern Inquiry Card (Zero Nested Boxes) -->
      <div style="background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; margin: 16px 0 14px 0;">
        <!-- Top: Sender Profile Header -->
        <div class="ud-card-pad" style="padding: 14px 16px; border-bottom: 1px solid #f1f5f9; background-color: #ffffff;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="width: 38px; vertical-align: top; padding-right: 10px;">
                <div style="width: 36px; height: 36px; border-radius: 50%; background-color: ${accentColor}18; color: ${accentColor}; font-weight: 700; font-size: 14px; line-height: 36px; text-align: center; border: 1px solid ${accentColor}35;">
                  ${(String(customerName || vars['customerName'] || vars['name'] || 'C')).charAt(0).toUpperCase().replace(/[^A-Z0-9]/g, 'C')}
                </div>
              </td>
              <td style="vertical-align: middle;">
                <div style="font-size: 14px; font-weight: 700; color: #0f172a; line-height: 1.3;">
                  ${senderName}
                </div>
                <div style="font-size: 12px; color: #64748b; margin-top: 2px; word-break: break-word;">
                  ${safeMailtoHref
                    ? `<a href="${escapeEmailHtml(safeMailtoHref)}" style="color: ${accentColor}; font-weight: 600; text-decoration: none;">${senderEmail}</a>`
                    : `<span style="color: ${accentColor}; font-weight: 600;">${senderEmail}</span>`}
                  ${senderPhone ? `<span style="color: #cbd5e1; margin: 0 5px;">•</span><span style="color: #475569;">${senderPhone}</span>` : ''}
                </div>
              </td>
              <td style="text-align: right; vertical-align: top; padding-left: 8px; font-size: 11px; color: #94a3b8;">
                ${submittedTime}
              </td>
            </tr>
          </table>
          ${msgSubject ? `
          <div style="margin-top: 10px; padding-top: 10px; border-top: 1px dashed #e2e8f0; font-size: 12px; line-height: 1.4;">
            <span style="color: #64748b; font-weight: 600;">Subject:</span>
            <span style="color: #0f172a; font-weight: 600; margin-left: 6px;">${msgSubject}</span>
          </div>` : ''}
        </div>

        <!-- Bottom: Customer Message Content (Direct Text with Accent Left-Border, No Inner Box) -->
        <div class="ud-card-pad" style="padding: 14px 16px; background-color: #f8fafc; font-family: ${EMAIL_FONT_STACK};">
          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #64748b; margin-bottom: 8px; font-family: ${EMAIL_FONT_STACK};">
            Customer Message
          </div>
          <div style="border-left: 3px solid ${accentColor}; padding-left: 12px; margin: 0; color: #1e293b; font-size: 13px; font-weight: 400; line-height: 1.65; white-space: pre-wrap; font-family: ${EMAIL_FONT_STACK};">${customerMsg}</div>
        </div>
      </div>
    `;
  }

  // 4. LOW STOCK ALERT (Admin Alert)
  if (tplKey === 'adminLowStock') {
    const alertProd = escapeEmailHtml(productName || vars['productName'] || vars['product_name'] || 'Featured Product');
    const alertStock = escapeEmailHtml(String(currentStock !== undefined ? currentStock : (vars['currentStock'] ?? '2')));
    const alertThreshold = escapeEmailHtml(String(minThreshold !== undefined ? minThreshold : (vars['minThreshold'] ?? '5')));
    const alertTime = escapeEmailHtml(vars['time'] || vars['timestamp'] || new Date().toLocaleString('en-US', { timeZone: 'Asia/Dhaka' }));

    return `
      <!-- Single Modern Low Stock Warning Card -->
      <div style="background-color: #ffffff; border: 1px solid #fde68a; border-radius: 14px; overflow: hidden; margin: 16px 0 14px 0; box-shadow: 0 2px 8px rgba(217, 119, 6, 0.06);">
        <!-- Warning Top Banner -->
        <div class="ud-card-pad" style="padding: 12px 16px; background-color: #fffbeb; border-bottom: 1px solid #fef3c7;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="vertical-align: middle;">
                <span style="display: inline-block; background-color: #d97706; color: #ffffff; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; padding: 3px 8px; border-radius: 6px;">
                  INVENTORY WARNING
                </span>
              </td>
              <td style="text-align: right; vertical-align: middle; font-size: 11px; color: #92400e; font-weight: 500;">
                ${alertTime}
              </td>
            </tr>
          </table>
        </div>

        <!-- Inventory Status Details -->
        <div class="ud-stock-pad" style="padding: 16px 16px;">
          <div style="font-size: 15px; font-weight: 700; color: #0f172a; line-height: 1.4; margin-bottom: 14px;">
            ${alertProd}
          </div>

          <table style="width: 100%; border-collapse: collapse; margin-bottom: 6px; font-family: ${EMAIL_FONT_STACK};">
            <tr>
              <td style="width: 50%; padding-right: 6px; vertical-align: top;">
                <div style="background-color: #fef2f2; border: 1px solid #fee2e2; border-radius: 10px; padding: 12px 10px; text-align: center;">
                  <span style="display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #dc2626; margin-bottom: 4px; font-family: ${EMAIL_FONT_STACK};">CURRENT REMAINING</span>
                  <span style="font-size: 24px; font-weight: 700; color: #dc2626; font-family: ${EMAIL_FONT_STACK};">
                    ${alertStock}
                  </span>
                  <span style="display: block; font-size: 11px; color: #ef4444; font-weight: 500; margin-top: 2px; font-family: ${EMAIL_FONT_STACK};">Units Left</span>
                </div>
              </td>
              <td style="width: 50%; padding-left: 6px; vertical-align: top;">
                <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 10px; text-align: center;">
                  <span style="display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #64748b; margin-bottom: 4px; font-family: ${EMAIL_FONT_STACK};">MIN SAFETY THRESHOLD</span>
                  <span style="font-size: 24px; font-weight: 700; color: #475569; font-family: ${EMAIL_FONT_STACK};">
                    ${alertThreshold}
                  </span>
                  <span style="display: block; font-size: 11px; color: #64748b; font-weight: 500; margin-top: 2px; font-family: ${EMAIL_FONT_STACK};">Units Minimum</span>
                </div>
              </td>
            </tr>
          </table>
        </div>
      </div>
    `;
  }

  return '';
}

export function buildResponsiveHtmlEmail(options: EmailRenderOptions): string {
  const branding: EmailBrandingSettings = {
    ...DEFAULT_EMAIL_BRANDING,
    ...(options.branding || {}),
    socialLinks: {
      ...DEFAULT_EMAIL_BRANDING.socialLinks,
      ...(options.branding?.socialLinks || {}),
    },
  };

  const accentColor = sanitizeEmailColor(options.accentColor || branding.brandColor, '#2563eb');
  const storeName = escapeEmailHtml(branding.storeName || 'UniqDrop');
  const rawLogoUrl = (branding.logoUrl || '').trim();
  const logoUrl = rawLogoUrl ? sanitizeEmailHref(rawLogoUrl, '') : '';
  const title = escapeEmailHtml(options.title || branding.storeName || 'UniqDrop');

  // Clean and prepare body text: strip duplicate leading greeting if greeting is already passed
  let cleanBodyText = (options.bodyText || '').trim();
  if (options.greeting) {
    const greetingMatch = options.greeting.trim().toLowerCase();
    const firstLine = cleanBodyText.split('\n')[0].trim().toLowerCase();
    if (firstLine === greetingMatch || firstLine.startsWith('dear ') || firstLine.startsWith('hello ') || firstLine.startsWith('hi ')) {
      cleanBodyText = cleanBodyText.replace(/^(dear|hello|hi)[^\n,]+,\s*/i, '').trim();
    }
  }

  // Format paragraphs and bullet lists cleanly for HTML email (HTML-escaped)
  const formattedBody = cleanBodyText
    .split('\n\n')
    .map((paragraph) => {
      const trimmed = paragraph.trim();
      if (!trimmed) return '';
      if (
        trimmed.includes('\n•') ||
        trimmed.startsWith('•') ||
        trimmed.includes('\n- ') ||
        trimmed.startsWith('- ')
      ) {
        const lines = trimmed.split('\n');
        const listItems = lines
          .map((l) => {
            const cleanLine = l.replace(/^[•\-]\s*/, '').trim();
            return cleanLine
              ? `<li style="margin-bottom: 6px; line-height: 1.6;">${escapeEmailHtml(cleanLine)}</li>`
              : '';
          })
          .filter(Boolean)
          .join('');
        return `<ul style="margin: 14px 0; padding-left: 20px; color: #334155; font-size: 14px; font-weight: 400; font-family: ${EMAIL_FONT_STACK};">${listItems}</ul>`;
      }
      return `<p style="margin: 0 0 14px 0; line-height: 1.7; color: #334155; font-size: 14px; font-weight: 400; font-family: ${EMAIL_FONT_STACK};">${escapeEmailHtml(trimmed).replace(
        /\n/g,
        '<br />'
      )}</p>`;
    })
    .filter(Boolean)
    .join('');

  // Optional Heading and Greeting HTML (1:1 matched with Admin Preview: 700 heading, 600 greeting)
  const headingHtml = options.heading
    ? `<h2 style="font-size: 20px; font-weight: 700; color: #0f172a; margin: 0 0 12px 0; line-height: 1.35; letter-spacing: -0.3px; font-family: ${EMAIL_FONT_STACK};">${escapeEmailHtml(options.heading)}</h2>`
    : '';
  const greetingHtml = options.greeting
    ? `<p style="font-size: 14px; font-weight: 600; color: #1e293b; margin: 0 0 14px 0; font-family: ${EMAIL_FONT_STACK};">${escapeEmailHtml(options.greeting)}</p>`
    : '';

  // Contextual Rich Card HTML (Order summary, items table, courier status card, etc.)
  const contextualDetailsHtml = buildEmailContextualDetailsHtml(options, accentColor);

  // Extract or build CTA button if provided
  let ctaButtonHtml = '';
  const safeCtaUrl = options.ctaUrl ? sanitizeEmailHref(options.ctaUrl, '') : '';
  if (safeCtaUrl && options.ctaText) {
    ctaButtonHtml = `
      <div style="text-align: center; margin: 22px 0 14px 0;">
        <a class="ud-cta-btn" href="${safeCtaUrl}" style="background-color: ${accentColor}; color: #ffffff; text-decoration: none; padding: 12px 26px; border-radius: 12px; font-weight: 700; font-size: 13px; display: inline-block; letter-spacing: 0.2px; box-shadow: 0 2px 8px rgba(0,0,0,0.08); font-family: ${EMAIL_FONT_STACK};">
          ${escapeEmailHtml(options.ctaText)}
        </a>
      </div>
    `;
  }

  // Footer Disclaimer / Support Note
  const footerNoteHtml = options.footerNote
    ? `
      <div style="margin-top: 18px; padding-top: 12px; border-top: 1px dashed #e2e8f0; text-align: center; font-size: 11px; color: #64748b; font-style: italic;">
        ${escapeEmailHtml(options.footerNote)}
      </div>
    `
    : '';

  // Social Links Bar (First-party hosted brand icon images)
  const assetBaseUrl = (
    (typeof process !== 'undefined' && process.env && (process.env.APP_URL || process.env.SITE_URL)) ||
    'https://uniqdrop.shop'
  ).replace(/\/$/, '');
  const SOCIAL_ICON_URLS: Record<string, string> = {
    facebook: `${assetBaseUrl}/images/social/facebook.png`,
    instagram: `${assetBaseUrl}/images/social/instagram.png`,
    whatsapp: `${assetBaseUrl}/images/social/whatsapp.png`,
    youtube: `${assetBaseUrl}/images/social/youtube.png`,
    tiktok: `${assetBaseUrl}/images/social/tiktok.png`,
  };

  const activeSocials: Array<{ key: string; label: string; url: string; iconUrl: string }> = [];
  if (branding.socialLinks?.facebook) {
    const u = sanitizeEmailHref(branding.socialLinks.facebook, '');
    if (u) activeSocials.push({ key: 'facebook', label: 'Facebook', url: u, iconUrl: SOCIAL_ICON_URLS.facebook });
  }
  if (branding.socialLinks?.instagram) {
    const u = sanitizeEmailHref(branding.socialLinks.instagram, '');
    if (u) activeSocials.push({ key: 'instagram', label: 'Instagram', url: u, iconUrl: SOCIAL_ICON_URLS.instagram });
  }
  if (branding.socialLinks?.whatsapp) {
    const u = sanitizeEmailHref(branding.socialLinks.whatsapp, '');
    if (u) activeSocials.push({ key: 'whatsapp', label: 'WhatsApp', url: u, iconUrl: SOCIAL_ICON_URLS.whatsapp });
  }
  if (branding.socialLinks?.youtube) {
    const u = sanitizeEmailHref(branding.socialLinks.youtube, '');
    if (u) activeSocials.push({ key: 'youtube', label: 'YouTube', url: u, iconUrl: SOCIAL_ICON_URLS.youtube });
  }
  if (branding.socialLinks?.tiktok) {
    const u = sanitizeEmailHref(branding.socialLinks.tiktok, '');
    if (u) activeSocials.push({ key: 'tiktok', label: 'TikTok', url: u, iconUrl: SOCIAL_ICON_URLS.tiktok });
  }

  const socialLinksHtml =
    activeSocials.length > 0
      ? `
      <div style="margin-bottom: 16px; text-align: center;">
        ${activeSocials
        .map(
          (s) => `
          <a href="${s.url}" target="_blank" rel="noopener noreferrer" style="display: inline-block; margin: 0 6px 6px 6px; text-decoration: none;" title="${s.label}">
            <img src="${s.iconUrl}" alt="${s.label}" width="26" height="26" style="width: 26px; height: 26px; display: inline-block; border: 0; outline: none; vertical-align: middle; border-radius: 6px;" />
          </a>`
        )
        .join('')}
      </div>`
      : '';

  // Global Footer (Render only if user configured any branding footer content)
  const safeFooterText = escapeEmailHtml((branding.footerText || '').trim());
  const safeFooterAddress = escapeEmailHtml((branding.footerAddress || '').trim());
  const safeSupportEmail = escapeEmailHtml((branding.supportEmail || '').trim());
  const safeSupportPhone = escapeEmailHtml((branding.supportPhone || '').trim());

  const hasFooterContent = Boolean(
    safeFooterText ||
    safeFooterAddress ||
    safeSupportEmail ||
    safeSupportPhone ||
    activeSocials.length > 0
  );

  const globalFooterHtml = hasFooterContent
    ? `
    <div class="ud-email-footer" style="background-color: #f8fafc; border-top: 1px solid #f1f5f9; padding: 18px 18px; text-align: center;">
      ${safeFooterText
      ? `<p style="margin: 0 0 12px 0; font-size: 13px; font-weight: 700; color: #334155;">${safeFooterText}</p>`
      : ''
    }
      ${socialLinksHtml}
      ${safeFooterAddress
      ? `<p style="margin: 0 0 8px 0; font-size: 10px; color: #94a3b8; line-height: 1.5;">${safeFooterAddress}</p>`
      : ''
    }
      ${safeSupportEmail || safeSupportPhone
      ? `<div style="font-size: 10px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 10px; margin-top: 10px;">
              ${safeSupportEmail
        ? `<span>Need support? Contact us: </span><a href="mailto:${safeSupportEmail}" style="color: ${accentColor}; text-decoration: none; font-weight: 600;">${safeSupportEmail}</a>`
        : ''
      }
              ${safeSupportPhone
        ? ` • <span>${safeSupportPhone}</span>`
        : ''
      }
            </div>`
      : ''
    }
      ${storeName
      ? `<p style="margin: 8px 0 0 0; font-size: 9px; color: #cbd5e1;">Copyright © ${new Date().getFullYear()} ${storeName}. All rights reserved.</p>`
      : ''
    }
    </div>`
    : '';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <!--[if !mso]><!-->
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+Bengali:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <!--<![endif]-->
  <style type="text/css">
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+Bengali:wght@400;500;600;700&display=swap');
    body, table, td, th, p, div, span, h1, h2, a, li {
      font-family: ${EMAIL_FONT_STACK};
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }
    @media only screen and (max-width: 600px) {
      .ud-email-body {
        padding: 0 !important;
      }
      .ud-email-card {
        border-radius: 12px !important;
      }
      .ud-email-header {
        padding: 14px 16px !important;
        border-radius: 12px 12px 0 0 !important;
      }
      .ud-email-shell-body {
        border-radius: 0 0 12px 12px !important;
      }
      .ud-email-content {
        padding: 18px 14px 16px 14px !important;
      }
      .ud-email-footer {
        padding: 16px 14px !important;
      }
      .ud-box {
        padding: 12px 12px !important;
        border-radius: 12px !important;
      }
      .ud-summary-val {
        font-size: 18px !important;
      }
      .ud-table-th-left {
        padding: 8px 8px 8px 10px !important;
      }
      .ud-table-th-mid {
        padding: 8px 4px !important;
        width: 36px !important;
      }
      .ud-table-th-right {
        padding: 8px 10px 8px 4px !important;
        width: 66px !important;
      }
      .ud-table-td-left {
        padding: 10px 6px 10px 10px !important;
      }
      .ud-table-td-mid {
        padding: 10px 4px !important;
        width: 36px !important;
      }
      .ud-table-td-right {
        padding: 10px 10px 10px 4px !important;
        width: 66px !important;
      }
      .ud-breakdown-wrap {
        padding: 10px 10px 4px 10px !important;
      }
      .ud-grand-total {
        padding: 10px 10px !important;
      }
      .ud-customer-label {
        width: 82px !important;
      }
      .ud-otp-wrap {
        padding: 16px 12px !important;
      }
      .ud-otp-code {
        padding: 8px 18px !important;
        font-size: 22px !important;
        letter-spacing: 4px !important;
      }
      .ud-card-pad {
        padding: 12px 12px !important;
      }
      .ud-stock-pad {
        padding: 14px 12px !important;
      }
      .ud-cta-btn {
        padding: 11px 22px !important;
      }
    }
  </style>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, th, p, div, span, h1, h2, a, li {
      font-family: 'Segoe UI', Arial, Helvetica, sans-serif !important;
    }
  </style>
  <![endif]-->
</head>
<body class="ud-email-body" style="margin: 0; padding: 0; background-color: #ffffff; font-family: ${EMAIL_FONT_STACK}; font-weight: 400; color: #1e293b; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;">
  <div class="ud-email-card" style="max-width: 620px; width: 100%; box-sizing: border-box; margin: 0 auto; background-color: #ffffff; border-radius: 14px; overflow: hidden; font-family: ${EMAIL_FONT_STACK};">
    <!-- Top Accent Header Banner - Left Aligned with Subtle Adjusted Size (No outer border) -->
    <div class="ud-email-header" style="background-color: ${accentColor}; padding: 14px 20px; text-align: left; color: #ffffff; border-radius: 14px 14px 0 0; font-family: ${EMAIL_FONT_STACK};">
      ${logoUrl
      ? `<img src="${logoUrl}" alt="${storeName}" style="max-height: 48px; max-width: 250px; height: auto; object-fit: contain; display: block;" />`
      : `<h1 style="color: #ffffff; margin: 0; font-size: 21px; font-weight: 700; letter-spacing: -0.4px; text-align: left; line-height: 1.2; font-family: ${EMAIL_FONT_STACK};">${storeName}</h1>`
    }
    </div>

    <!-- Body & Footer Wrapper (Border starts below the logo section) -->
    <div class="ud-email-shell-body" style="border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 14px 14px; overflow: hidden; background-color: #ffffff;">
      <!-- Main Content Body -->
      <div class="ud-email-content" style="padding: 22px 18px 18px 18px;">
        ${headingHtml}
        ${greetingHtml}
        ${formattedBody}
        ${contextualDetailsHtml}
        ${options.additionalContentHtml || ''}
        ${ctaButtonHtml}
        ${footerNoteHtml}
      </div>

      ${globalFooterHtml}
    </div>
  </div>
</body>
</html>
  `.trim();
}

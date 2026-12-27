import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion } from 'motion/react';
import { useShop } from '../../context/ShopContext';
import { ShippingAddress, PaymentMethod } from '../../types';
import { getApiUrl } from '../../utils/api';
import { BKashLogo, NagadLogo, RocketLogo, CardsLogo } from '../common/PaymentIcons';
import {
  computeRequiredAdvanceAmount,
  getConfiguredAdvanceWallets,
  validateAdvancePaymentProof,
  DEFAULT_ADVANCE_DELIVERY_INSTRUCTION,
  type AdvancePaymentMethod,
} from '../../utils/advanceDeliveryValidation';
import { validateManualWalletProof } from '../../utils/paymentValidation';
import { ItemVariantMeta } from '../common/ItemVariantMeta';
import { QuantityStepper } from '../common/QuantityStepper';
import {
  Truck,
  CreditCard,
  MapPin,
  AlertCircle,
  Copy,
  Check,
  Zap,
  Tag,
  User,
  Phone,
  Mail,
  FileText,
  ChevronDown,
  X,
  ArrowRight,
} from 'lucide-react';



const BD_DISTRICTS = [
  'Dhaka',
  'Bagerhat',
  'Bandarban',
  'Barguna',
  'Barishal',
  'Bhola',
  'Bogura',
  'Brahmanbaria',
  'Chandpur',
  'Chapainawabganj',
  'Chattogram',
  'Chuadanga',
  'Cox\'s Bazar',
  'Cumilla',
  'Dinajpur',
  'Faridpur',
  'Feni',
  'Gaibandha',
  'Gazipur',
  'Gopalganj',
  'Habiganj',
  'Jamalpur',
  'Jashore',
  'Jhalokathi',
  'Jhenaidah',
  'Joypurhat',
  'Khagrachhari',
  'Khulna',
  'Kishoreganj',
  'Kurigram',
  'Kushtia',
  'Lakshmipur',
  'Lalmonirhat',
  'Madaripur',
  'Magura',
  'Manikganj',
  'Meherpur',
  'Moulvibazar',
  'Munshiganj',
  'Mymensingh',
  'Naogaon',
  'Narail',
  'Narayanganj',
  'Narsingdi',
  'Natore',
  'Netrokona',
  'Nilphamari',
  'Noakhali',
  'Pabna',
  'Panchagarh',
  'Patuakhali',
  'Pirojpur',
  'Rajbari',
  'Rajshahi',
  'Rangamati',
  'Rangpur',
  'Satkhira',
  'Shariatpur',
  'Sherpur',
  'Sirajganj',
  'Sunamganj',
  'Sylhet',
  'Tangail',
  'Thakurgaon',
];


export const normalizeDistrict = (rawDistrict?: string): string => {
  if (!rawDistrict) return 'Dhaka';
  const trimmed = rawDistrict.trim();
  const foundExact = BD_DISTRICTS.find((d) => d.toLowerCase() === trimmed.toLowerCase());
  if (foundExact) return foundExact;

  const aliases: Record<string, string> = {
    chapainawabganj: 'Chapainawabganj',
    nawabganj: 'Chapainawabganj',
    chittagong: 'Chattogram',
    comilla: 'Cumilla',
    bogra: 'Bogura',
    jessore: 'Jashore',
    barisal: 'Barishal',
    coxsbazar: "Cox's Bazar",
    'coxs bazar': "Cox's Bazar",
    'cox-bazar': "Cox's Bazar",
    dacca: 'Dhaka',
    dhakacity: 'Dhaka',
  };
  const lower = trimmed.toLowerCase().replace(/[^a-z]/g, '');
  for (const [aliasKey, targetDistrict] of Object.entries(aliases)) {
    if (lower.includes(aliasKey) || aliasKey.includes(lower)) {
      return targetDistrict;
    }
  }

  return trimmed;
};

export const getSavedCustomerAddress = (
  user: any,
  registeredUsers?: any[],
  orders?: any[]
): ShippingAddress | null => {
  if (!user) return null;

  const hasContent = (addr?: Partial<ShippingAddress>) =>
    Boolean(addr && (addr.address?.trim() || addr.thana?.trim() || addr.district?.trim()));

  // 1. user.addresses (first valid address)
  if (Array.isArray(user.addresses) && user.addresses.length > 0) {
    const valid = user.addresses.find((a: any) => hasContent(a));
    if (valid) {
      return {
        fullName: (valid.fullName || user.name || '').trim(),
        phone: (valid.phone || user.phone || '').trim(),
        email: (valid.email || user.email || '').trim(),
        division: valid.division || user.division || 'Dhaka',
        district: normalizeDistrict(valid.district || user.district || 'Dhaka'),
        thana: (valid.thana || user.thana || '').trim(),
        address: (valid.address || '').trim(),
        orderNotes: valid.orderNotes || '',
      };
    }
  }

  // 2. Direct properties on user (user.address, user.district, user.thana)
  if (user.address?.trim() || (user.district && user.district !== 'Dhaka' && user.thana?.trim())) {
    return {
      fullName: (user.name || '').trim(),
      phone: (user.phone || '').trim(),
      email: (user.email || '').trim(),
      division: user.division || 'Dhaka',
      district: normalizeDistrict(user.district || 'Dhaka'),
      thana: (user.thana || '').trim(),
      address: (user.address || '').trim(),
      orderNotes: '',
    };
  }

  // 3. RegisteredUser matching
  const cleanEmail = (user.email || '').trim().toLowerCase();
  const cleanPhone = (user.phone || '').replace(/\D/g, '');
  const regUser = registeredUsers?.find(
    (u) =>
      (user.id && u.id === user.id) ||
      (cleanEmail && u.email && u.email.toLowerCase() === cleanEmail) ||
      (cleanPhone && u.phone && u.phone.replace(/\D/g, '') === cleanPhone)
  );

  if (regUser) {
    if (Array.isArray(regUser.addresses) && regUser.addresses.length > 0) {
      const valid = regUser.addresses.find((a: any) => hasContent(a));
      if (valid) {
        return {
          fullName: (valid.fullName || regUser.name || user.name || '').trim(),
          phone: (valid.phone || regUser.phone || user.phone || '').trim(),
          email: (valid.email || regUser.email || user.email || '').trim(),
          division: valid.division || regUser.division || 'Dhaka',
          district: normalizeDistrict(valid.district || 'Dhaka'),
          thana: (valid.thana || '').trim(),
          address: (valid.address || '').trim(),
          orderNotes: valid.orderNotes || '',
        };
      }
    }
    if (regUser.address?.trim()) {
      return {
        fullName: (regUser.name || user.name || '').trim(),
        phone: (regUser.phone || user.phone || '').trim(),
        email: (regUser.email || user.email || '').trim(),
        division: regUser.division || 'Dhaka',
        district: normalizeDistrict(regUser.district || 'Dhaka'),
        thana: (regUser.thana || '').trim(),
        address: regUser.address.trim(),
        orderNotes: '',
      };
    }
  }

  // 4. Past Order shippingAddress if no explicit addresses found
  if (Array.isArray(orders) && orders.length > 0) {
    const pastOrder = orders.find((o) => {
      if (o.isDeleted) return false;
      if (o.customerId && user.id && o.customerId === user.id) return true;
      const oEmail = (o.customerEmail || '').trim().toLowerCase();
      if (cleanEmail && oEmail && oEmail === cleanEmail) return true;
      const oPhone = (o.customerPhone || o.shippingAddress?.phone || '').replace(/\D/g, '');
      if (cleanPhone.length >= 10 && oPhone.length >= 10 && (oPhone === cleanPhone || oPhone.slice(-10) === cleanPhone.slice(-10))) return true;
      return false;
    });

    if (pastOrder?.shippingAddress && (pastOrder.shippingAddress.address?.trim() || pastOrder.shippingAddress.thana?.trim())) {
      const s = pastOrder.shippingAddress;
      return {
        fullName: (s.fullName || user.name || '').trim(),
        phone: (s.phone || user.phone || '').trim(),
        email: (s.email || user.email || '').trim(),
        division: s.division || 'Dhaka',
        district: normalizeDistrict(s.district || 'Dhaka'),
        thana: (s.thana || '').trim(),
        address: (s.address || '').trim(),
        orderNotes: '',
      };
    }
  }

  return null;
};

interface CheckoutPageProps {
  onOrderPlacedSuccess: (orderId: string) => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({ onOrderPlacedSuccess }) => {
  const {
    cart,
    cartSubtotal,
    updateCartQuantity,
    removeFromCart,
    appliedCoupon,
    applyCouponCode,
    removeCoupon,
    discountAmount,
    deliveryLocation,
    setDeliveryLocation,
    deliveryFee,
    isCartFreeDelivery,
    cartTotal,
    shippingZones,
    getShippingZoneForDistrict,
    placeOrder,
    user,
    registeredUsers,
    orders,
    updateUserProfile,
    settings,
    showToast,
    setActiveTab,
  } = useShop();

  const [couponInput, setCouponInput] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  // Always start at the very top of checkout page on initial mount or page refresh
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, []);

  const [hasManuallyEditedAddress, setHasManuallyEditedAddress] = useState(false);
  const [saveAddressToAccount, setSaveAddressToAccount] = useState(true);

  // Initialize form with customer's saved delivery information if logged in
  const [formData, setFormData] = useState<ShippingAddress>(() => {
    const saved = getSavedCustomerAddress(user, registeredUsers, orders);
    if (saved) {
      return {
        fullName: saved.fullName || user?.name || '',
        phone: saved.phone || user?.phone || '',
        email: saved.email || user?.email || '',
        division: saved.division || 'Dhaka',
        district: normalizeDistrict(saved.district || 'Dhaka'),
        thana: saved.thana || '',
        address: saved.address || '',
        orderNotes: '',
      };
    }
    return {
      fullName: user?.name || '',
      phone: user?.phone || '',
      email: user?.email || '',
      division: 'Dhaka',
      district: 'Dhaka',
      thana: '',
      address: '',
      orderNotes: '',
    };
  });

  // Set delivery location matching shipping zone if initial saved district is configured
  useEffect(() => {
    if (formData.district) {
      const matchedZone = getShippingZoneForDistrict(formData.district);
      const isInsideZone = matchedZone
        ? matchedZone.code === 'inside_dhaka' || matchedZone.name.toLowerCase().includes('inside')
        : formData.district === 'Dhaka';
      setDeliveryLocation(isInsideZone ? 'Inside Dhaka' : 'Outside Dhaka');
    }
  }, []);

  // Automatically sync saved address when user/profile hydrates after initial render
  useEffect(() => {
    if (!user) return;

    const saved = getSavedCustomerAddress(user, registeredUsers, orders);
    if (saved && !hasManuallyEditedAddress) {
      setFormData((prev) => {
        // If address field is empty or was not modified, fill with saved address
        if (!prev.address.trim()) {
          const targetDistrict = normalizeDistrict(saved.district || 'Dhaka');
          const matchedZone = getShippingZoneForDistrict(targetDistrict);
          const isInsideZone = matchedZone
            ? matchedZone.code === 'inside_dhaka' || matchedZone.name.toLowerCase().includes('inside')
            : targetDistrict === 'Dhaka';
          setDeliveryLocation(isInsideZone ? 'Inside Dhaka' : 'Outside Dhaka');
          return {
            ...prev,
            fullName: prev.fullName.trim() ? prev.fullName : (saved.fullName || user.name || ''),
            phone: prev.phone.trim() ? prev.phone : (saved.phone || user.phone || ''),
            email: prev.email.trim() ? prev.email : (saved.email || user.email || ''),
            division: saved.division || prev.division || 'Dhaka',
            district: targetDistrict,
            thana: saved.thana || prev.thana || '',
            address: saved.address || prev.address || '',
          };
        }
        return prev;
      });
    } else if (!hasManuallyEditedAddress) {
      setFormData((prev) => ({
        ...prev,
        fullName: prev.fullName.trim() ? prev.fullName : (user.name || ''),
        phone: prev.phone.trim() ? prev.phone : (user.phone || ''),
        email: prev.email.trim() ? prev.email : (user.email || ''),
      }));
    }
  }, [user, registeredUsers, orders, hasManuallyEditedAddress, setDeliveryLocation]);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash on Delivery');
  const [mobileWalletNumber, setMobileWalletNumber] = useState('');
  const [mobileTrxId, setMobileTrxId] = useState('');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(true);

  // Dynamic Shipping Zone Resolution directly from Shipping Zones
  const activeZone = useMemo(() => {
    return getShippingZoneForDistrict(formData.district, deliveryLocation);
  }, [formData.district, deliveryLocation, getShippingZoneForDistrict, shippingZones]);

  const insideZone = useMemo(() => {
    return getShippingZoneForDistrict('Dhaka', 'Inside Dhaka');
  }, [getShippingZoneForDistrict, shippingZones]);

  const outsideZone = useMemo(() => {
    return getShippingZoneForDistrict(undefined, 'Outside Dhaka');
  }, [getShippingZoneForDistrict, shippingZones]);

  const isCouponFreeShipping = Boolean(
    appliedCoupon && appliedCoupon.discountType === 'free_shipping'
  );

  const totalCartWeightKg = useMemo(() => {
    return cart.reduce(
      (sum, item) => sum + (Number(item.product?.weightKg) || 0) * (Number(item.quantity) || 1),
      0
    );
  }, [cart]);

  const isCodOrder = paymentMethod === 'Cash on Delivery';

  const hasCodAdvanceRequired = useMemo(() => {
    if (!isCodOrder) return false;
    return cart.some(
      (c) =>
        c.product?.requireAdvanceDelivery ||
        settings?.enableAdvanceDeliveryGlobally ||
        settings?.paymentSettings?.cod?.requireAdvanceFee
    );
  }, [isCodOrder, cart, settings]);

  const isOnlineFreeShippingEligible = useMemo(() => {
    if (isCodOrder) return false;
    if (settings.freeShippingThreshold > 0 && cartSubtotal >= settings.freeShippingThreshold) return true;
    return cart.some((c) => {
      const prod = c.product;
      if (!prod) return false;
      if (prod.isFreeDelivery || prod.isFreeShipping) return true;
      if (Array.isArray(prod.tags)) {
        return prod.tags.some((t) => {
          const tag = String(t).toLowerCase().trim();
          return tag === 'free-delivery' || tag === 'freedelivery' || tag === 'free delivery';
        });
      }
      return false;
    });
  }, [isCodOrder, settings.freeShippingThreshold, cartSubtotal, cart]);

  const isGlobalFreeDelivery = useMemo(() => {
    return (
      !hasCodAdvanceRequired &&
      Number(settings.freeShippingThreshold) > 0 &&
      cartSubtotal >= Number(settings.freeShippingThreshold)
    );
  }, [hasCodAdvanceRequired, settings.freeShippingThreshold, cartSubtotal]);

  const effectiveDeliveryFee = useMemo(() => {
    if (isCartFreeDelivery || isCouponFreeShipping || isOnlineFreeShippingEligible || isGlobalFreeDelivery) return 0;
    if (activeZone) {
      if (
        !hasCodAdvanceRequired &&
        activeZone.freeShippingThreshold &&
        activeZone.freeShippingThreshold > 0 &&
        cartSubtotal >= activeZone.freeShippingThreshold
      ) {
        return 0;
      }
      const baseRate = Number(activeZone.rate) || 0;
      const extraRate = Math.max(0, Number(activeZone.extraKgRate) || 0);
      const extraKgFee =
        totalCartWeightKg > 1 && extraRate > 0 ? Math.ceil(totalCartWeightKg - 1) * extraRate : 0;
      return baseRate + extraKgFee;
    }
    return deliveryFee;
  }, [
    isCartFreeDelivery,
    isCouponFreeShipping,
    isOnlineFreeShippingEligible,
    isGlobalFreeDelivery,
    hasCodAdvanceRequired,
    activeZone,
    cartSubtotal,
    deliveryFee,
    totalCartWeightKg,
  ]);

  const baseCartTotal = useMemo(() => {
    return Math.max(0, cartSubtotal - discountAmount) + (cart.length > 0 ? effectiveDeliveryFee : 0);
  }, [cartSubtotal, discountAmount, cart.length, effectiveDeliveryFee]);

  const gatewayFeePercent = useMemo(() => {
    const ps = settings?.paymentSettings;
    if (paymentMethod === 'bKash') return Math.max(0, Number(ps?.bkash?.extraFeePercent) || 0);
    if (paymentMethod === 'Nagad') return Math.max(0, Number(ps?.nagad?.extraFeePercent) || 0);
    if (paymentMethod === 'Rocket') return Math.max(0, Number(ps?.rocket?.extraFeePercent) || 0);
    if (paymentMethod === 'SSLCommerz / Card') return Math.max(0, Number(ps?.sslcommerz?.extraFeePercent) || 0);
    return 0;
  }, [paymentMethod, settings?.paymentSettings]);

  const gatewaySurchargeAmount = useMemo(() => {
    return gatewayFeePercent > 0 ? Math.round((baseCartTotal * gatewayFeePercent) / 100) : 0;
  }, [baseCartTotal, gatewayFeePercent]);

  const effectiveCartTotal = useMemo(() => {
    return baseCartTotal + gatewaySurchargeAmount;
  }, [baseCartTotal, gatewaySurchargeAmount]);

  // Advance Delivery Fee States
  const [advancePaymentMethod, setAdvancePaymentMethod] = useState<AdvancePaymentMethod>('bKash');
  const [advanceSenderNumber, setAdvanceSenderNumber] = useState('');
  const [advanceTrxId, setAdvanceTrxId] = useState('');
  const [advanceTouched, setAdvanceTouched] = useState(false);
  const [copiedWallet, setCopiedWallet] = useState<string | null>(null);

  // Dynamic Payment Gateway availability from Store Payment Settings & Active Shipping Zone COD flag + COD Limits
  const zoneAllowsCod = activeZone ? activeZone.codAvailable !== false : true;
  const codSettings = settings?.paymentSettings?.cod;
  const codAllowedZonesList = Array.isArray(codSettings?.allowedZones)
    ? codSettings!.allowedZones.map((z) => String(z).trim().toLowerCase()).filter(Boolean)
    : [];
  const activeZoneNameLower = String(activeZone?.name || deliveryLocation || '').trim().toLowerCase();
  const codSettingsAllowsZone =
    codAllowedZonesList.length === 0 ||
    !activeZoneNameLower ||
    codAllowedZonesList.some(
      (az) => az === activeZoneNameLower || activeZoneNameLower.includes(az) || az.includes(activeZoneNameLower)
    );
  const codMinLimit = Math.max(0, Number(codSettings?.minOrderAmount) || 0);
  const codMaxLimit = Math.max(0, Number(codSettings?.maxOrderAmount) || 0);
  const withinCodMin = codMinLimit === 0 || baseCartTotal >= codMinLimit;
  const withinCodMax = codMaxLimit === 0 || baseCartTotal <= codMaxLimit;
  const isCodEnabled = (codSettings?.enabled ?? true) && zoneAllowsCod && codSettingsAllowsZone && withinCodMin && withinCodMax;
  const isBkashEnabled = settings?.paymentSettings?.bkash?.enabled ?? false;
  const isNagadEnabled = settings?.paymentSettings?.nagad?.enabled ?? false;
  const isRocketEnabled = settings?.paymentSettings?.rocket?.enabled ?? false;
  const isSslcommerzEnabled = settings?.paymentSettings?.sslcommerz?.enabled ?? false;
  const isBkashDirectApi = settings?.paymentSettings?.bkash?.mode === 'api';
  const isNagadDirectApi = settings?.paymentSettings?.nagad?.mode === 'api';
  const isSelectedDirectRedirect =
    (paymentMethod === 'bKash' && isBkashDirectApi) ||
    (paymentMethod === 'Nagad' && isNagadDirectApi);
  const requiresManualWalletProof =
    (paymentMethod === 'bKash' && !isBkashDirectApi) ||
    (paymentMethod === 'Nagad' && !isNagadDirectApi) ||
    paymentMethod === 'Rocket';

  useEffect(() => {
    const isCurrentMethodAvailable =
      (paymentMethod === 'Cash on Delivery' && isCodEnabled) ||
      (paymentMethod === 'bKash' && isBkashEnabled) ||
      (paymentMethod === 'Nagad' && isNagadEnabled) ||
      (paymentMethod === 'Rocket' && isRocketEnabled) ||
      (paymentMethod === 'SSLCommerz / Card' && isSslcommerzEnabled);

    if (!isCurrentMethodAvailable) {
      if (isCodEnabled) setPaymentMethod('Cash on Delivery');
      else if (isBkashEnabled) setPaymentMethod('bKash');
      else if (isNagadEnabled) setPaymentMethod('Nagad');
      else if (isRocketEnabled) setPaymentMethod('Rocket');
      else if (isSslcommerzEnabled) setPaymentMethod('SSLCommerz / Card');
    }
  }, [isCodEnabled, isBkashEnabled, isNagadEnabled, isRocketEnabled, isSslcommerzEnabled, paymentMethod]);

  const configuredAdvanceWallets = useMemo(() => getConfiguredAdvanceWallets(settings), [settings]);

  useEffect(() => {
    if (
      configuredAdvanceWallets.length > 0 &&
      !configuredAdvanceWallets.some((w) => w.method === advancePaymentMethod)
    ) {
      setAdvancePaymentMethod(configuredAdvanceWallets[0].method);
    }
  }, [configuredAdvanceWallets, advancePaymentMethod]);

  const advanceCalc = useMemo(
    () =>
      computeRequiredAdvanceAmount({
        items: cart.map((item) => ({
          requireAdvanceDelivery: item?.product?.requireAdvanceDelivery,
          advanceDeliveryAmount: item?.product?.advanceDeliveryAmount,
        })),
        settings,
        deliveryFee: effectiveDeliveryFee,
        paymentMethod,
        totalAmount: effectiveCartTotal,
      }),
    [cart, settings, effectiveDeliveryFee, paymentMethod, effectiveCartTotal]
  );

  const hasAdvanceRequiredItem = advanceCalc.required;
  const advanceChargeAmount = advanceCalc.amount;

  const handleCopyNumber = (num: string, walletName: string) => {
    if (!num) return;
    navigator.clipboard.writeText(num.replace(/\s+/g, ''));
    setCopiedWallet(walletName);
    showToast(`${walletName} number copied: ${num}`, 'success');
    setTimeout(() => setCopiedWallet(null), 2500);
  };

  const abandonedCaptureAbortRef = useRef<AbortController | null>(null);
  const orderSubmittingOrPlacedRef = useRef(false);

  // Capture Incomplete / Abandoned Checkouts in the background once phone is entered
  useEffect(() => {
    const rawPhone = (formData.phone || '').trim().replace(/\D/g, '');
    if (
      submitting ||
      orderSubmittingOrPlacedRef.current ||
      rawPhone.length !== 11 ||
      !/^01[3-9]\d{8}$/.test(rawPhone) ||
      cart.length === 0
    ) {
      return;
    }

    const controller = new AbortController();
    abandonedCaptureAbortRef.current = controller;

    const timer = setTimeout(() => {
      if (orderSubmittingOrPlacedRef.current) return;

      const itemsPayload = cart.map((item) => ({
        productId: item.product.id,
        productName: item.product.name,
        image: item.selectedVariant?.image || item.product.images?.[0] || '',
        price: Number(item.selectedVariant?.price || item.product.salePrice) || 0,
        quantity: item.quantity,
        selectedVariant: item.selectedVariant,
        selectedVariation: item.selectedVariant?.name,
        selectedColor: item.selectedColor,
        selectedSize: item.selectedSize,
      }));

      fetch(getApiUrl('/api/abandoned-checkouts'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          customerName: formData.fullName || 'Guest Shopper',
          customerPhone: rawPhone,
          customerEmail: formData.email || undefined,
          shippingAddress: formData,
          items: itemsPayload,
          subtotal: cartSubtotal,
          discountAmount,
          totalAmount: effectiveCartTotal,
          deliveryLocation: activeZone?.name || deliveryLocation,
          status: 'Abandoned',
        }),
      }).catch(() => { });
    }, 2500);

    return () => {
      clearTimeout(timer);
      controller.abort();
      if (abandonedCaptureAbortRef.current === controller) {
        abandonedCaptureAbortRef.current = null;
      }
    };
  }, [
    submitting,
    formData.phone,
    formData.fullName,
    formData.email,
    formData.division,
    formData.district,
    formData.thana,
    formData.address,
    cart,
    cartSubtotal,
    effectiveCartTotal,
    deliveryLocation,
    discountAmount,
    activeZone,
  ]);

  if (cart.length === 0) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-3 sm:px-4 text-center space-y-4">
        <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto">
          <Truck className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900">Your Cart is Empty</h2>
        <p className="text-slate-500 text-sm">
          Please add items to your cart before proceeding to checkout.
        </p>
        <button
          type="button"
          onClick={() => setActiveTab('shop')}
          className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-3 rounded-xl shadow-md shadow-blue-600/20 text-sm transition-all active:scale-95 cursor-pointer"
        >
          <span>Browse Shop</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    if (name === 'address' || name === 'thana' || name === 'district') {
      setHasManuallyEditedAddress(true);
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setApplyingCoupon(true);
    setCouponError(null);
    try {
      const res = await applyCouponCode(couponInput.trim(), formData.phone, formData.email);
      if (res.success) {
        setCouponInput('');
        showToast(res.message || 'Coupon applied!', 'success');
      } else {
        setCouponError(res.message || 'Invalid coupon code');
      }
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!agreeTerms) {
      showToast('Please agree to the Terms & Conditions to complete your order.', 'error');
      return;
    }

    setPhoneTouched(true);

    if (!formData.fullName.trim() || !formData.phone.trim() || !formData.district.trim() || !formData.thana.trim() || !formData.address.trim()) {
      showToast('Please fill in all required fields: Name, Phone, District, Thana, and Address.', 'error');
      return;
    }

    if (paymentMethod === 'Cash on Delivery' && !isCodEnabled) {
      if (!zoneAllowsCod || !codSettingsAllowsZone) {
        showToast(`Cash on Delivery is unavailable for ${activeZone?.name || formData.district}. Please select an online or mobile payment method.`, 'error');
      } else if (!withinCodMin) {
        showToast(`Cash on Delivery requires a minimum order of ৳${codMinLimit.toLocaleString()}.`, 'error');
      } else if (!withinCodMax) {
        showToast(`Cash on Delivery limit is ৳${codMaxLimit.toLocaleString()}. Please pay online via bKash, Nagad, or Card.`, 'error');
      } else {
        showToast('Cash on Delivery is currently disabled. Please select an active payment method.', 'error');
      }
      return;
    }

    const cleanPhoneDigits = formData.phone.trim().replace(/\D/g, '');
    if (cleanPhoneDigits.length !== 11 || !/^01[3-9]\d{8}$/.test(cleanPhoneDigits)) {
      showToast('Enter a valid phone number (11 digits starting with 01)', 'error');
      return;
    }

    // Advance Delivery Fee Validation (COD only)
    let validatedAdvanceProof: { method: AdvancePaymentMethod; senderNumber: string; trxId: string } | undefined;
    if (hasAdvanceRequiredItem) {
      setAdvanceTouched(true);
      const proofCheck = validateAdvancePaymentProof({
        method: advancePaymentMethod,
        senderNumber: advanceSenderNumber,
        trxId: advanceTrxId,
      });
      if (!proofCheck.valid || !proofCheck.sanitized) {
        showToast(
          proofCheck.error || 'Please enter a valid 11-digit sender number and Transaction ID (TrxID).',
          'error'
        );
        const elem = document.getElementById('advance-delivery-section');
        if (elem) elem.scrollIntoView({ behavior: 'smooth' });
        return;
      }
      validatedAdvanceProof = proofCheck.sanitized;
    }

    let validatedManualWallet: { walletNumber: string; trxId: string } | undefined;
    if (requiresManualWalletProof) {
      const walletCheck = validateManualWalletProof({
        method: paymentMethod,
        walletNumber: mobileWalletNumber,
        trxId: mobileTrxId,
      });
      if (!walletCheck.valid || !walletCheck.sanitized) {
        showToast(
          walletCheck.error || `Please enter a valid ${paymentMethod} number and Transaction ID (TrxID)`,
          'error'
        );
        return;
      }
      validatedManualWallet = walletCheck.sanitized;
    }

    try {
      setSubmitting(true);
      orderSubmittingOrPlacedRef.current = true;
      abandonedCaptureAbortRef.current?.abort();
      const advanceInfo =
        hasAdvanceRequiredItem && validatedAdvanceProof
          ? {
            required: true,
            amount: advanceChargeAmount,
            method: validatedAdvanceProof.method,
            senderNumber: validatedAdvanceProof.senderNumber,
            trxId: validatedAdvanceProof.trxId,
            verified: false,
          }
          : undefined;

      const walletInfo = requiresManualWalletProof && validatedManualWallet
        ? {
          mobileWalletNumber: validatedManualWallet.walletNumber,
          mobileTrxId: validatedManualWallet.trxId,
        }
        : undefined;

      const createdOrder = await placeOrder(formData, paymentMethod, advanceInfo, walletInfo);
      if (createdOrder) {
        // Auto-save address to user's profile if user is logged in and saveAddressToAccount is enabled
        if (user && saveAddressToAccount && formData.address.trim()) {
          try {
            const currentAddresses = Array.isArray(user.addresses) ? [...user.addresses] : [];
            const newAddr: ShippingAddress = {
              fullName: formData.fullName.trim() || user.name,
              phone: formData.phone.trim() || user.phone || '',
              email: formData.email.trim() || user.email || '',
              address: formData.address.trim(),
              district: formData.district.trim(),
              thana: formData.thana.trim(),
              division: (formData.division || 'Dhaka').trim(),
            };

            const currentPrimary = currentAddresses[0];
            const isAlreadyCurrentPrimary =
              currentPrimary &&
              currentPrimary.address.trim().toLowerCase() === newAddr.address.toLowerCase() &&
              currentPrimary.district.trim().toLowerCase() === newAddr.district.toLowerCase() &&
              (currentPrimary.thana || '').trim().toLowerCase() === newAddr.thana.toLowerCase();

            if (!isAlreadyCurrentPrimary) {
              // AUD-21: Preserve existing saved addresses instead of overwriting the full list
              const dedupedExisting = currentAddresses.filter(
                (a) =>
                  !(
                    (a.address || '').trim().toLowerCase() === newAddr.address.toLowerCase() &&
                    (a.district || '').trim().toLowerCase() === newAddr.district.toLowerCase() &&
                    (a.thana || '').trim().toLowerCase() === newAddr.thana.toLowerCase()
                  )
              );
              updateUserProfile({
                addresses: [newAddr, ...dedupedExisting].slice(0, 5),
                address: newAddr.address,
                district: newAddr.district,
                thana: newAddr.thana,
                division: newAddr.division,
              }).catch(() => { });
            }
          } catch {
            // non-critical address auto-save catch
          }
        }

        // If customer selected an online Direct API gateway (SSLCommerz / bKash API / Nagad API), initiate gateway session & redirect
        const directGatewayEndpoint =
          paymentMethod === 'SSLCommerz / Card'
            ? '/api/payments/sslcommerz/initiate'
            : paymentMethod === 'bKash' && isBkashDirectApi
              ? '/api/payments/bkash/initiate'
              : paymentMethod === 'Nagad' && isNagadDirectApi
                ? '/api/payments/nagad/initiate'
                : null;

        if (directGatewayEndpoint) {
          if (createdOrder.paymentToken) {
            try {
              sessionStorage.setItem(`uniqdrop_order_pay_token_${createdOrder.id}`, createdOrder.paymentToken);
            } catch { }
          }
          try {
            const initRes = await fetch(getApiUrl(directGatewayEndpoint), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderId: createdOrder.id,
                paymentToken: createdOrder.paymentToken,
              }),
            });
            const initData = await initRes.json().catch(() => ({}));
            if (initRes.ok && initData.gatewayUrl) {
              window.location.href = initData.gatewayUrl;
              return;
            }
            showToast(initData?.error || `Could not launch ${paymentMethod} checkout gateway. Your order is saved with Pending payment.`, 'warning');
          } catch (initErr) {
            console.warn(`${paymentMethod} gateway session initiation fallback:`, initErr);
            showToast(`Network error opening ${paymentMethod} gateway. Please retry payment from order tracking.`, 'warning');
          }
        }

        try {
          sessionStorage.setItem('uniqdrop_last_order_id', createdOrder.id);
          localStorage.setItem('uniqdrop_last_order_id', createdOrder.id);
          localStorage.setItem('uniqdrop_last_placed_order', JSON.stringify(createdOrder));
        } catch { }

        onOrderPlacedSuccess(createdOrder.id);
      } else {
        orderSubmittingOrPlacedRef.current = false;
      }
    } catch {
      orderSubmittingOrPlacedRef.current = false;
      showToast('Order processing failed. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1320px] mx-auto py-6 sm:py-8 px-3 sm:px-4">
      {/* Breadcrumb Navigation - Minimal & Premium */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[14px] mb-4 sm:mb-6 font-medium text-slate-500">
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="hover:text-slate-900 transition-colors cursor-pointer"
        >
          Home
        </button>
        <span className="text-slate-300 select-none">/</span>
        <button
          type="button"
          onClick={() => setActiveTab('cart')}
          className="hover:text-slate-900 transition-colors cursor-pointer"
        >
          Cart
        </button>
        <span className="text-slate-300 select-none">/</span>
        <span className="font-semibold text-slate-900">
          Checkout
        </span>
      </nav>

      <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)] gap-5 lg:gap-6 items-start">
        {/* Left Form Column */}
        <div className="space-y-5">
          {/* Billing Information */}
          <div className="bg-white p-3.5 min-[360px]:p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-blue-200 shadow-xs space-y-4">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2.5">
              <MapPin className="w-5.5 h-5.5 sm:w-6 sm:h-6 text-blue-600 shrink-0" />
              <span>Billing Information</span>
            </h3>

            {/* Full Name & Phone Number */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Full Name <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    name="fullName"
                    required
                    value={formData.fullName}
                    onChange={handleInputChange}
                    placeholder="Enter your full name"
                    className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                  />
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Phone Number <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <input
                    type="tel"
                    name="phone"
                    required
                    value={formData.phone}
                    onChange={(e) => {
                      const digitsOnly = e.target.value.replace(/\D/g, '');
                      setFormData((prev) => ({ ...prev, phone: digitsOnly }));
                    }}
                    onBlur={() => setPhoneTouched(true)}
                    placeholder="01XXXXXXXXX"
                    className={`w-full bg-white border rounded-xl pl-9 pr-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ${phoneTouched && (formData.phone.length !== 11 || !/^01[3-9]\d{8}$/.test(formData.phone))
                      ? 'border-rose-400 focus:ring-rose-100 focus:border-rose-500'
                      : 'border-slate-200 focus:ring-blue-100 focus:border-blue-600'
                      }`}
                  />
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                {phoneTouched && (formData.phone.length !== 11 || !/^01[3-9]\d{8}$/.test(formData.phone)) && (
                  <p className="text-xs sm:text-sm font-medium text-rose-600 mt-1.5 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> Please enter a valid 11-digit phone number
                  </p>
                )}
              </div>
            </div>

            {/* Email Address (Optional) */}
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Email Address <span className="text-slate-400 font-normal text-xs">(Optional)</span>
              </label>
              <div className="relative">
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  placeholder="Enter your email address"
                  className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                />
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Delivery Zone Selector */}
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Delivery Zone <span className="text-rose-600">*</span>
              </label>
              <div className="relative grid grid-cols-2 gap-1.5 p-1 bg-slate-100/90 rounded-xl select-none">
                <button
                  type="button"
                  onClick={() => {
                    setDeliveryLocation('Inside Dhaka');
                    setFormData((prev) => ({ ...prev, district: 'Dhaka' }));
                  }}
                  className={`relative h-9 px-2 rounded-lg text-xs sm:text-sm whitespace-nowrap transition-colors duration-200 z-10 cursor-pointer flex items-center justify-center ${deliveryLocation === 'Inside Dhaka'
                    ? 'text-white'
                    : 'text-slate-700 hover:text-slate-900'
                    }`}
                >
                  {deliveryLocation === 'Inside Dhaka' && (
                    <motion.div
                      layoutId="checkoutDeliveryZonePill"
                      className="absolute inset-0 bg-blue-600 rounded-lg shadow-xs pointer-events-none"
                      transition={{
                        type: 'spring',
                        stiffness: 450,
                        damping: 35,
                      }}
                    />
                  )}
                  <motion.span
                    className="relative z-10 flex items-center justify-center gap-1 sm:gap-1.5 font-semibold text-center"
                    animate={{
                      scale: deliveryLocation === 'Inside Dhaka' ? 1.02 : 0.98,
                    }}
                    transition={{
                      type: 'spring',
                      stiffness: 450,
                      damping: 35,
                    }}
                  >
                    <span>Inside Dhaka</span>
                    <span
                      className={`text-[11px] sm:text-xs transition-colors duration-200 ${deliveryLocation === 'Inside Dhaka' ? 'text-blue-100 font-medium' : 'text-slate-500 font-normal'
                        }`}
                    >
                      (৳{insideZone?.rate ?? settings?.shippingFeeInsideDhaka ?? 80})
                    </span>
                  </motion.span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDeliveryLocation('Outside Dhaka');
                    setFormData((prev) => ({
                      ...prev,
                      district: prev.district === 'Dhaka' ? 'Gazipur' : prev.district,
                    }));
                  }}
                  className={`relative h-9 px-2 rounded-lg text-xs sm:text-sm whitespace-nowrap transition-colors duration-200 z-10 cursor-pointer flex items-center justify-center ${deliveryLocation === 'Outside Dhaka'
                    ? 'text-white'
                    : 'text-slate-700 hover:text-slate-900'
                    }`}
                >
                  {deliveryLocation === 'Outside Dhaka' && (
                    <motion.div
                      layoutId="checkoutDeliveryZonePill"
                      className="absolute inset-0 bg-blue-600 rounded-lg shadow-xs pointer-events-none"
                      transition={{
                        type: 'spring',
                        stiffness: 450,
                        damping: 35,
                      }}
                    />
                  )}
                  <motion.span
                    className="relative z-10 flex items-center justify-center gap-1 sm:gap-1.5 font-semibold text-center"
                    animate={{
                      scale: deliveryLocation === 'Outside Dhaka' ? 1.02 : 0.98,
                    }}
                    transition={{
                      type: 'spring',
                      stiffness: 450,
                      damping: 35,
                    }}
                  >
                    <span>Outside Dhaka</span>
                    <span
                      className={`text-[11px] sm:text-xs transition-colors duration-200 ${deliveryLocation === 'Outside Dhaka' ? 'text-blue-100 font-medium' : 'text-slate-500 font-normal'
                        }`}
                    >
                      (৳{outsideZone?.rate ?? settings?.shippingFeeOutsideDhaka ?? 120})
                    </span>
                  </motion.span>
                </button>
              </div>
            </div>

            {/* Full Street Address */}
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Full Address <span className="text-rose-600">*</span>
              </label>
              <textarea
                name="address"
                required
                rows={2}
                value={formData.address}
                onChange={handleInputChange}
                placeholder="House No, Road No, Flat/Apartment, Block, Area..."
                className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm text-slate-900 font-medium placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
              />
            </div>

            {/* District & Thana - Upazila */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* District */}
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  District <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <select
                    name="district"
                    value={formData.district}
                    onChange={(e) => {
                      const newDistrict = e.target.value;
                      setFormData((prev) => ({
                        ...prev,
                        district: newDistrict,
                      }));
                      const matched = getShippingZoneForDistrict(newDistrict);
                      if (matched) {
                        if (
                          matched.code === 'inside_dhaka' ||
                          matched.name.toLowerCase().includes('inside') ||
                          (matched.districts.length === 1 && matched.districts[0] === 'Dhaka')
                        ) {
                          setDeliveryLocation('Inside Dhaka');
                        } else {
                          setDeliveryLocation('Outside Dhaka');
                        }
                      }
                    }}
                    className="w-full bg-white border border-slate-200 rounded-xl pl-3.5 pr-10 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all cursor-pointer appearance-none"
                  >
                    {BD_DISTRICTS.map((dist) => (
                      <option key={dist} value={dist}>
                        {dist}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none stroke-[2]" />
                </div>
              </div>

              {/* Thana - Upazila */}
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Thana - Upazila <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  name="thana"
                  required
                  value={formData.thana}
                  onChange={handleInputChange}
                  placeholder="e.g. Mirpur / Dhanmondi / Sadar"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 font-medium placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                />
              </div>
            </div>

            {/* Order Notes (Optional) */}
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                Order Notes <span className="text-slate-400 font-normal text-xs">(Optional)</span>
              </label>
              <textarea
                name="orderNotes"
                rows={2}
                value={formData.orderNotes || ''}
                onChange={handleInputChange}
                placeholder="Notes about your order, e.g. special delivery instructions..."
                className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm text-slate-900 font-medium placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
              />
            </div>

            {/* Auto-save address checkbox for logged in customer */}
            {user && (
              <label className="flex items-center gap-2.5 cursor-pointer text-xs sm:text-sm font-semibold text-slate-700 select-none pt-1">
                <input
                  type="checkbox"
                  checked={saveAddressToAccount}
                  onChange={(e) => setSaveAddressToAccount(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
                />
                <span>Save this delivery address to my account profile</span>
              </label>
            )}
          </div>

          {/* Payment Method */}
          <div className="bg-white p-3.5 min-[360px]:p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-blue-200 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-blue-600" /> Payment Method
            </h3>

            <div className="space-y-3">
              {(!zoneAllowsCod || !codSettingsAllowsZone) && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Cash on Delivery is currently unavailable for <strong className="font-semibold">{activeZone?.name || deliveryLocation}</strong>. Please use a prepaid payment method below.
                  </span>
                </div>
              )}
              {(codSettings?.enabled ?? true) && zoneAllowsCod && codSettingsAllowsZone && (!withinCodMin || !withinCodMax) && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    {!withinCodMin
                      ? `Cash on Delivery requires a minimum order of ৳${codMinLimit.toLocaleString()}.`
                      : `Cash on Delivery is available up to ৳${codMaxLimit.toLocaleString()}. Please pay via bKash, Nagad, or Card for this order.`}
                  </span>
                </div>
              )}
              {/* Cash on Delivery */}
              {isCodEnabled && (
                <label
                  className={`flex items-start gap-3 p-4 rounded-2xl border cursor-pointer transition-all ${paymentMethod === 'Cash on Delivery'
                    ? 'border-slate-300 bg-slate-50/70'
                    : 'border-slate-200 hover:bg-slate-50'
                    }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'Cash on Delivery'}
                    onChange={() => setPaymentMethod('Cash on Delivery')}
                    className="mt-1 text-blue-600 focus:ring-blue-500"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm sm:text-base text-slate-900">
                      Cash on Delivery
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Pay with cash upon delivery
                    </p>
                  </div>
                </label>
              )}

              {/* bKash */}
              {isBkashEnabled && (
                <label
                  className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${paymentMethod === 'bKash'
                    ? 'border-slate-300 bg-slate-50/70'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'bKash'}
                    onChange={() => setPaymentMethod('bKash')}
                    className="mt-0.5 text-pink-600 focus:ring-pink-500"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-sm text-pink-700">bKash Payment</p>
                      <div className="bg-white px-2 py-0.5 rounded border border-pink-200 shadow-2xs h-6 flex items-center justify-center">
                        <BKashLogo className="h-3.5 w-auto" />
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Pay securely using bKash app or dial *247# to {settings?.storeName || 'UniqDrop'}.
                    </p>
                  </div>
                </label>
              )}

              {/* Nagad */}
              {isNagadEnabled && (
                <label
                  className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${paymentMethod === 'Nagad'
                    ? 'border-slate-300 bg-slate-50/70'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'Nagad'}
                    onChange={() => setPaymentMethod('Nagad')}
                    className="mt-0.5 text-orange-600 focus:ring-orange-500"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-sm text-orange-700">Nagad Payment</p>
                      <div className="bg-white px-2 py-0.5 rounded border border-orange-200 shadow-2xs h-6 flex items-center justify-center">
                        <NagadLogo className="h-3.5 w-auto" />
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Send payment via Nagad app or *167# dial code.
                    </p>
                  </div>
                </label>
              )}

              {/* Rocket */}
              {isRocketEnabled && (
                <label
                  className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${paymentMethod === 'Rocket'
                    ? 'border-slate-300 bg-slate-50/70'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'Rocket'}
                    onChange={() => setPaymentMethod('Rocket')}
                    className="mt-0.5 text-purple-600 focus:ring-purple-500"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-sm text-purple-700">Rocket Payment</p>
                      <div className="bg-white px-2 py-0.5 rounded border border-purple-200 shadow-2xs h-6 flex items-center justify-center">
                        <RocketLogo className="h-3.5 w-auto" />
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Send payment via DBBL Rocket app or *322# dial code.
                    </p>
                  </div>
                </label>
              )}

              {/* Cards / Online Banking */}
              {isSslcommerzEnabled && (
                <label
                  className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${paymentMethod === 'SSLCommerz / Card'
                    ? 'border-slate-300 bg-slate-50/70'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'SSLCommerz / Card'}
                    onChange={() => setPaymentMethod('SSLCommerz / Card')}
                    className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-sm text-slate-900">Visa / Mastercard / Banking</p>
                      <div className="bg-white px-2 py-0.5 rounded border border-slate-200 shadow-2xs h-6 flex items-center justify-center">
                        <CardsLogo className="h-3.5 w-auto" />
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Pay using debit/credit cards or online banking.
                    </p>
                  </div>
                </label>
              )}
            </div>

            {/* Direct API Redirect Info Box (bKash / Nagad Official PGW) */}
            {isSelectedDirectRedirect && (
              <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 text-emerald-950 space-y-1.5 shadow-2xs">
                <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                  Instant {paymentMethod} Online Checkout
                </p>
                <p className="text-xs text-emerald-800 leading-relaxed">
                  After clicking <strong>Place Order</strong>, you will be securely redirected to the official{' '}
                  <strong>{paymentMethod}</strong> checkout page to pay{' '}
                  <strong>৳{effectiveCartTotal.toLocaleString()}</strong> using your wallet number, OTP, and PIN. No manual TrxID entry required.
                </p>
              </div>
            )}

            {/* Mobile Banking Wallet Input Field (Manual Send Money Mode) */}
            {requiresManualWalletProof && (() => {
              const walletMeta =
                paymentMethod === 'bKash'
                  ? {
                    number: (settings?.paymentSettings?.bkash?.merchantNumber || '').trim(),
                    accountType: settings?.paymentSettings?.bkash?.accountType || 'personal',
                    instruction: (settings?.paymentSettings?.bkash?.instruction || '').trim(),
                  }
                  : paymentMethod === 'Nagad'
                    ? {
                      number: (settings?.paymentSettings?.nagad?.merchantNumber || '').trim(),
                      accountType: settings?.paymentSettings?.nagad?.accountType || 'personal',
                      instruction: (settings?.paymentSettings?.nagad?.instruction || '').trim(),
                    }
                    : {
                      number: (settings?.paymentSettings?.rocket?.merchantNumber || '').trim(),
                      accountType: 'personal',
                      instruction: (settings?.paymentSettings?.rocket?.instruction || '').trim(),
                    };

              const accountTypeLabel =
                walletMeta.accountType === 'merchant'
                  ? 'Merchant (Payment)'
                  : walletMeta.accountType === 'agent'
                    ? 'Agent (Cash Out)'
                    : 'Personal (Send Money)';

              const actionVerb =
                walletMeta.accountType === 'merchant'
                  ? 'Pay'
                  : walletMeta.accountType === 'agent'
                    ? 'Cash Out'
                    : 'Send';

              return (
                <div className="p-4 sm:p-5 rounded-2xl bg-blue-50/60 border border-blue-200/80 text-slate-800 space-y-3.5 shadow-2xs">
                  <p className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                    {paymentMethod} Instructions:
                  </p>
                  {walletMeta.instruction && (
                    <p className="text-xs text-slate-700 bg-white/80 border border-blue-100 rounded-xl px-3 py-2 leading-relaxed font-medium">
                      {walletMeta.instruction}
                    </p>
                  )}
                  <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside font-medium leading-relaxed">
                    <li>
                      {actionVerb} total amount <strong className="text-slate-900 font-bold">৳{effectiveCartTotal.toLocaleString()}</strong> to {settings?.storeName || 'UniqDrop'}{' '}
                      {accountTypeLabel} #: {' '}
                      {walletMeta.number ? (
                        <strong className="font-bold text-blue-700 select-all">{walletMeta.number}</strong>
                      ) : (
                        <strong className="font-semibold text-amber-800">
                          Contact support ({settings?.phone || settings?.whatsapp || 'Store Support'})
                        </strong>
                      )}
                    </li>
                    <li>Enter your {paymentMethod} account number & transaction ID below.</li>
                  </ol>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="text-xs text-slate-700 block mb-1 font-semibold">
                        Your {paymentMethod} Number <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        placeholder={paymentMethod === 'Rocket' ? 'e.g. 01700000000 (11–12 digits)' : 'e.g. 01700000000'}
                        value={mobileWalletNumber}
                        onChange={(e) => setMobileWalletNumber(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                      />
                    </div>

                    <div>
                      <label className="text-xs text-slate-700 block mb-1 font-semibold">
                        TrxID <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. B98X12903"
                        value={mobileTrxId}
                        onChange={(e) => setMobileTrxId(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold uppercase text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                      />
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* 3.1 ADVANCE DELIVERY CHARGE SECTION (COD Orders Only) */}
          {hasAdvanceRequiredItem && (
            <div
              id="advance-delivery-section"
              className="bg-amber-50/70 p-4 sm:p-5 rounded-xl border border-amber-300 shadow-2xs space-y-3.5"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2 border-b border-amber-200/80 pb-2.5 flex-wrap">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <Zap className="w-4 h-4 fill-current" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-amber-950 flex items-center gap-1.5">
                      Advance Delivery Charge (৳{advanceChargeAmount.toLocaleString()})
                    </h3>
                  </div>
                </div>
                <span className="text-xs font-bold text-amber-900 bg-white px-2.5 py-0.5 rounded-full border border-amber-200">
                  {configuredAdvanceWallets.length > 0
                    ? configuredAdvanceWallets.map((w) => w.method).join(' / ')
                    : 'bKash / Nagad'}
                </span>
              </div>

              {/* Short crisp instruction */}
              <p className="text-[13px] text-amber-950 font-medium leading-relaxed">
                {settings?.advanceDeliveryInstruction?.trim() || DEFAULT_ADVANCE_DELIVERY_INSTRUCTION}
              </p>

              {/* Official Store Payment Numbers (Only configured wallets — no hardcoded fallbacks) */}
              {configuredAdvanceWallets.length > 0 ? (
                <div
                  className={`grid grid-cols-1 gap-2.5 ${configuredAdvanceWallets.length === 1
                      ? 'sm:grid-cols-1'
                      : configuredAdvanceWallets.length === 3
                        ? 'sm:grid-cols-3'
                        : 'sm:grid-cols-2'
                    }`}
                >
                  {configuredAdvanceWallets.map((wallet) => {
                    const isCopied = copiedWallet === wallet.method;
                    const theme =
                      wallet.method === 'bKash'
                        ? {
                          border: 'border-pink-200',
                          label: 'text-pink-700',
                          btn: 'bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-200',
                          logo: <BKashLogo className="h-3.5 w-auto shrink-0" />,
                        }
                        : wallet.method === 'Nagad'
                          ? {
                            border: 'border-orange-200',
                            label: 'text-orange-700',
                            btn: 'bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200',
                            logo: <NagadLogo className="h-3.5 w-auto shrink-0" />,
                          }
                          : {
                            border: 'border-purple-200',
                            label: 'text-purple-700',
                            btn: 'bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200',
                            logo: <RocketLogo className="h-3.5 w-auto shrink-0" />,
                          };

                    return (
                      <div
                        key={wallet.method}
                        className={`bg-white px-3 py-2 rounded-lg border ${theme.border} flex items-center justify-between gap-2 shadow-2xs`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {theme.logo}
                          <div className="min-w-0">
                            <p className={`text-[10px] font-bold ${theme.label} uppercase`}>
                              {wallet.method} ({wallet.actionLabel})
                            </p>
                            <p className="text-xs font-bold text-slate-900 truncate font-mono">{wallet.number}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyNumber(wallet.number, wallet.method)}
                          className={`px-2.5 py-1 rounded-md font-bold text-xs flex items-center gap-1 transition-all cursor-pointer shrink-0 ${isCopied ? 'bg-emerald-600 text-white' : theme.btn
                            }`}
                        >
                          {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{isCopied ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white/90 px-3.5 py-2.5 rounded-lg border border-amber-200 text-xs font-medium text-amber-900">
                  Please contact store support ({settings?.phone || settings?.whatsapp || 'support'}) for the official advance delivery wallet number.
                </div>
              )}

              {/* Compact Verification Inputs */}
              <div className="bg-white p-3.5 rounded-lg border border-amber-200/90 space-y-2.5 shadow-2xs">
                {/* Method Pill Selector */}
                {(() => {
                  const selectableMethods: AdvancePaymentMethod[] =
                    configuredAdvanceWallets.length > 0
                      ? configuredAdvanceWallets.map((w) => w.method)
                      : ['bKash', 'Nagad'];
                  return (
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-xs font-semibold text-slate-700 shrink-0">Method:</span>
                      <div className="flex items-center gap-2 flex-wrap">
                        {selectableMethods.map((methodOption) => {
                          const isSelected = advancePaymentMethod === methodOption;
                          const activeCls =
                            methodOption === 'bKash'
                              ? 'border-pink-600 bg-pink-50 text-pink-700 ring-1 ring-pink-500/20'
                              : methodOption === 'Nagad'
                                ? 'border-orange-600 bg-orange-50 text-orange-700 ring-1 ring-orange-500/20'
                                : 'border-purple-600 bg-purple-50 text-purple-700 ring-1 ring-purple-500/20';
                          return (
                            <button
                              key={methodOption}
                              type="button"
                              onClick={() => setAdvancePaymentMethod(methodOption)}
                              className={`py-1.5 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${isSelected ? activeCls : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                            >
                              {methodOption === 'bKash' && <BKashLogo className="h-3 w-auto" />}
                              {methodOption === 'Nagad' && <NagadLogo className="h-3 w-auto" />}
                              {methodOption === 'Rocket' && <RocketLogo className="h-3 w-auto" />}
                              <span>{methodOption}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* 2 Inputs Side-by-Side */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                  <div>
                    <label htmlFor="checkout-advance-sender" className="block text-xs font-semibold text-slate-700 mb-1">
                      {advancePaymentMethod} Sender Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="checkout-advance-sender"
                      type="tel"
                      required
                      maxLength={16}
                      placeholder="01XXXXXXXXX"
                      value={advanceSenderNumber}
                      onChange={(e) => setAdvanceSenderNumber(e.target.value)}
                      className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm text-slate-900 font-medium placeholder:text-slate-400 focus:outline-none transition-all ${advanceTouched && !validateAdvancePaymentProof({ method: advancePaymentMethod, senderNumber: advanceSenderNumber, trxId: 'TEMP1234' }).valid
                        ? 'border-rose-400 ring-2 ring-rose-100 focus:border-rose-500'
                        : 'border-slate-200 focus:ring-2 focus:ring-blue-100 focus:border-blue-600'
                        }`}
                    />
                  </div>

                  <div>
                    <label htmlFor="checkout-advance-trxid" className="block text-xs font-semibold text-slate-700 mb-1">
                      Transaction ID (TrxID) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="checkout-advance-trxid"
                      type="text"
                      required
                      maxLength={32}
                      placeholder="e.g. B98X12903"
                      value={advanceTrxId}
                      onChange={(e) => setAdvanceTrxId(e.target.value)}
                      className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm font-bold uppercase text-slate-900 placeholder:text-slate-400 focus:outline-none transition-all ${advanceTouched && !/^[A-Z0-9_-]{4,32}$/.test(advanceTrxId.trim().toUpperCase())
                        ? 'border-rose-400 ring-2 ring-rose-100 focus:border-rose-500'
                        : 'border-slate-200 focus:ring-2 focus:ring-blue-100 focus:border-blue-600'
                        }`}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Order Summary Column */}
        <div className="space-y-6">
          <div className="bg-white p-3.5 min-[360px]:p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-blue-200 shadow-xs space-y-4 sticky top-24">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 pb-3 border-b border-slate-100">
              Order Summary
            </h3>

            {/* Cart Items list preview (no horizontal or cramped internal scrollbar) */}
            <div className="divide-y divide-slate-100 overflow-x-hidden">
              {cart.map((item, idx) => {
                const variantMatch = {
                  selectedVariantId: item.selectedVariant?.id,
                  selectedSpec: item.selectedSpec,
                  selectedColor: item.selectedColor,
                  selectedSize: item.selectedSize,
                };
                const unitPrice = item.selectedVariant?.price || item.product.salePrice;
                const lineTotal = unitPrice * item.quantity;

                return (
                  <div key={idx} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-2.5 sm:gap-3.5 min-w-0">
                    <img
                      src={item.selectedVariant?.image || (item.product?.images && item.product.images[0]) || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e'}
                      alt={item.product?.name || 'Product'}
                      className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover border border-slate-100 shrink-0 mt-0.5"
                    />
                    <div className="flex-1 min-w-0">
                      {/* Title Row + Cross Remove Icon */}
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium text-slate-900 text-[13.5px] sm:text-[15px] leading-snug break-words flex-1 min-w-0">
                          {item.product.name}
                        </p>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.product.id, variantMatch)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50/70 rounded-lg transition-colors shrink-0 cursor-pointer -mt-0.5 active:scale-90"
                          title="Remove item"
                          aria-label={`Remove ${item.product.name} from order`}
                        >
                          <X className="w-4 h-4 stroke-[1.9]" />
                        </button>
                      </div>

                      {/* Variant / Color / Size matching Cart Drawer */}
                      <ItemVariantMeta
                        selectedVariant={item.selectedVariant}
                        selectedSpec={item.selectedSpec}
                        selectedColor={item.selectedColor}
                        selectedSize={item.selectedSize}
                        className="mt-1"
                      />

                      {/* Bottom Row: Quantity Stepper (Left) + Blue Price (Right) */}
                      <div className="flex items-center justify-between gap-2 mt-2.5 flex-wrap">
                        <QuantityStepper
                          quantity={item.quantity}
                          itemName={item.product.name}
                          onDecrease={() => updateCartQuantity(item.product.id, item.quantity - 1, variantMatch)}
                          onIncrease={() => updateCartQuantity(item.product.id, item.quantity + 1, variantMatch)}
                        />

                        <span className="font-bold text-blue-600 text-[15px] sm:text-base whitespace-nowrap text-right tabular-nums ml-auto">
                          ৳{lineTotal.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Coupon Code Section */}
            <div className="py-4 border-t border-b border-slate-100">
              {appliedCoupon ? (
                <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200/80 px-3.5 py-2.5 rounded-2xl text-sm">
                  <div className="flex items-center gap-2 text-emerald-900 font-semibold min-w-0">
                    <Tag className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="truncate">Coupon "{appliedCoupon.code}" applied</span>
                  </div>
                  <button
                    type="button"
                    onClick={removeCoupon}
                    className="text-rose-600 hover:text-rose-700 font-semibold text-xs sm:text-sm ml-2 cursor-pointer shrink-0 transition-colors"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex gap-2">
                    <div className="relative flex-1 min-w-0">
                      <input
                        type="text"
                        value={couponInput}
                        onChange={(e) => {
                          setCouponInput(e.target.value);
                          if (couponError) setCouponError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleApplyCoupon(e);
                          }
                        }}
                        placeholder="Enter Coupon Code"
                        className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-3 py-2.5 text-sm uppercase font-bold text-slate-900 placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
                      />
                      <Tag className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      disabled={applyingCoupon || !couponInput.trim()}
                      style={{ backgroundColor: 'var(--brand-secondary, #0f172a)' }}
                      className="hover:opacity-90 disabled:bg-slate-300 text-white font-semibold text-sm px-4 py-2.5 rounded-xl transition-all cursor-pointer shrink-0 shadow-xs"
                    >
                      {applyingCoupon ? '...' : 'Apply'}
                    </button>
                  </div>
                  {couponError && (
                    <p className="text-xs text-rose-600 font-semibold">{couponError}</p>
                  )}
                </div>
              )}
            </div>

            {/* Price Calculations */}
            <div className="space-y-2.5 text-sm sm:text-base">
              <div className="flex justify-between text-slate-600 font-medium">
                <span>Subtotal</span>
                <span className="font-medium text-slate-900">৳{cartSubtotal.toLocaleString()}</span>
              </div>

              <div className="flex justify-between items-center text-slate-600 font-medium">
                <span className="flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-emerald-600" />
                  <span>Delivery Charge ({activeZone?.name || deliveryLocation})</span>
                </span>
                {effectiveDeliveryFee === 0 || isCartFreeDelivery || isCouponFreeShipping ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 rounded-full text-xs sm:text-sm">
                    <span className="line-through text-slate-400 font-normal text-xs">
                      ৳{activeZone?.rate ?? (deliveryLocation === 'Inside Dhaka' ? (settings?.shippingFeeInsideDhaka ?? 80) : (settings?.shippingFeeOutsideDhaka ?? 120))}
                    </span>
                    <span>Free Delivery</span>
                  </span>
                ) : (
                  <span className="font-medium text-slate-900">৳{effectiveDeliveryFee}</span>
                )}
              </div>

              {appliedCoupon && appliedCoupon.discountType === 'free_shipping' && (
                <div className="flex justify-between text-emerald-600 font-semibold bg-emerald-50/70 px-3 py-2 rounded-xl border border-emerald-200/60">
                  <span className="flex items-center gap-1.5">
                    <Truck className="w-4 h-4" />
                    Free Delivery Coupon ({appliedCoupon.code})
                  </span>
                  <span>100% Free Shipping</span>
                </div>
              )}

              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold bg-emerald-50/70 px-3 py-2 rounded-xl border border-emerald-200/60">
                  <span className="flex items-center gap-1.5">
                    <Tag className="w-4 h-4" />
                    Coupon Discount ({appliedCoupon?.code})
                  </span>
                  <span>-৳{discountAmount.toLocaleString()}</span>
                </div>
              )}

              {gatewaySurchargeAmount > 0 && (
                <div className="flex justify-between text-slate-600 font-medium">
                  <span>{paymentMethod} Gateway Fee ({gatewayFeePercent}%)</span>
                  <span className="font-medium text-slate-900">+৳{gatewaySurchargeAmount.toLocaleString()}</span>
                </div>
              )}

              <div className="flex justify-between items-baseline pt-3 border-t border-slate-200">
                <span className="text-base sm:text-lg font-bold text-slate-900">Grand Total</span>
                <span className="text-xl sm:text-2xl font-bold text-blue-600">৳{effectiveCartTotal.toLocaleString()}</span>
              </div>
            </div>

            {/* Terms & Conditions Consent */}
            <div className="pt-1">
              <div className="flex items-start gap-2.5">
                <label
                  htmlFor="checkout-agree-terms"
                  className="relative flex items-center justify-center mt-[2px] cursor-pointer shrink-0 select-none"
                >
                  <input
                    id="checkout-agree-terms"
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`w-4 h-4 rounded-[5px] border flex items-center justify-center transition-all duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500/30 peer-focus-visible:ring-offset-1 ${agreeTerms
                      ? 'bg-blue-600 border-blue-600 text-white shadow-2xs'
                      : 'bg-white border-rose-400 ring-2 ring-rose-100/80 text-transparent hover:border-rose-500'
                      }`}
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                </label>

                <p className="text-[12.5px] sm:text-[13px] leading-relaxed text-slate-500">
                  <label htmlFor="checkout-agree-terms" className="cursor-pointer select-none">
                    I agree to the{' '}
                  </label>
                  {[
                    { label: 'Privacy Policy', href: '/privacy-policy' },
                    { label: 'Terms & Conditions', href: '/terms-conditions' },
                    { label: 'Refund Policy', href: '/refund-policy' },
                  ].map((policy, idx, arr) => (
                    <React.Fragment key={policy.href}>
                      <a
                        href={policy.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-700 hover:text-blue-600 font-medium transition-colors"
                      >
                        {policy.label}
                      </a>
                      {idx < arr.length - 2 && (
                        <label htmlFor="checkout-agree-terms" className="cursor-pointer select-none">
                          ,{' '}
                        </label>
                      )}
                      {idx === arr.length - 2 && (
                        <label htmlFor="checkout-agree-terms" className="cursor-pointer select-none">
                          , and{' '}
                        </label>
                      )}
                    </React.Fragment>
                  ))}
                  <label htmlFor="checkout-agree-terms" className="cursor-pointer select-none">
                    .
                  </label>
                </p>
              </div>

              {!agreeTerms && (
                <p className="mt-1.5 pl-6.5 text-[11.5px] font-medium text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Please accept our store policies to place your order.</span>
                </p>
              )}
            </div>

            {/* Submit Order Action */}
            <button
              type="submit"
              disabled={submitting || !agreeTerms}
              className={`w-full font-semibold py-3.5 sm:py-4 px-6 rounded-2xl shadow-lg flex items-center justify-center text-[15px] sm:text-base tracking-normal transition-all select-none ${submitting || !agreeTerms
                ? 'bg-slate-300 text-slate-500 shadow-none cursor-not-allowed opacity-60'
                : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/25 active:scale-95 cursor-pointer'
                }`}
            >
              <span>{submitting ? 'Placing Order...' : 'Place Order'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

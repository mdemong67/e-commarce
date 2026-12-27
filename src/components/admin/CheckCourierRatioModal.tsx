import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  X,
  ShieldCheck,
  ShieldAlert,
  PackageCheck,
  Search,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  Ban,
  Copy,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { formatBdPhoneForWhatsApp } from '../../utils/courierValidation';

interface CheckCourierRatioModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPhone?: string;
  initialCustomerName?: string;
}

export const CheckCourierRatioModal: React.FC<CheckCourierRatioModalProps> = ({
  isOpen,
  onClose,
  initialPhone = '',
  initialCustomerName = '',
}) => {
  const {
    checkCustomerCourierSuccessRate,
    orders,
    blockedCustomers,
    blockCustomerPhone,
    unblockCustomerPhone,
    showToast,
    can,
  } = useShop();

  const canManageBlacklist = can('customers', 'edit') || can('site_settings', 'edit');

  const [phoneInput, setPhoneInput] = useState(initialPhone);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [showFullPhone, setShowFullPhone] = useState(false);

  // Quick suggestions from recent customer orders
  const recentCustomerSuggestions = useMemo(() => {
    const map = new Map<string, { phone: string; name: string }>();
    (orders || [])
      .filter((o) => !o?.isDeleted && o?.customerPhone)
      .slice(0, 30)
      .forEach((o) => {
        const clean = String(o.customerPhone || '').replace(/\D/g, '');
        if (clean.length === 11 && !map.has(clean)) {
          map.set(clean, { phone: clean, name: o.customerName || 'Customer' });
        }
      });
    return Array.from(map.values()).slice(0, 5);
  }, [orders]);

  const handleCheck = useCallback(
    async (targetPhone: string) => {
      const clean = String(targetPhone || '').trim().replace(/\D/g, '');
      if (!clean) {
        setErrorMessage('Please enter a valid phone number');
        return;
      }

      setIsLoading(true);
      setHasSearched(true);
      setErrorMessage(null);
      try {
        const data: any = await checkCustomerCourierSuccessRate(clean);
        if (!data || data.error || data.success === false) {
          setErrorMessage(data?.message || data?.error || 'Failed to retrieve courier records');
          setResult(null);
        } else {
          setResult(data);
        }
      } catch (err: any) {
        console.error('Courier ratio check failed:', err);
        setErrorMessage(err?.message || 'Network error while checking courier records');
        setResult(null);
      } finally {
        setIsLoading(false);
      }
    },
    [checkCustomerCourierSuccessRate]
  );

  useEffect(() => {
    if (isOpen) {
      setErrorMessage(null);
      if (initialPhone) {
        setPhoneInput(initialPhone);
        handleCheck(initialPhone);
      } else {
        setPhoneInput('');
        setResult(null);
        setHasSearched(false);
      }
    }
  }, [isOpen, initialPhone, handleCheck]);

  if (!isOpen) return null;

  const currentPhoneDigits = (phoneInput || '').replace(/\D/g, '');
  const isCurrentPhoneBlacklisted = Boolean(
    currentPhoneDigits &&
      (result?.isBlacklisted ||
        (blockedCustomers || []).some(
          (b) => (b?.phone || '').replace(/\D/g, '') === currentPhoneDigits
        ))
  );

  const handleToggleBlacklist = async () => {
    if (!currentPhoneDigits) return;
    if (!canManageBlacklist) {
      showToast('You do not have permission to modify the customer blacklist.', 'error');
      return;
    }
    setActionLoading(true);
    try {
      if (isCurrentPhoneBlacklisted) {
        await unblockCustomerPhone(currentPhoneDigits);
        showToast('Phone number removed from blacklist', 'success');
      } else {
        const reason =
          result?.decision === 'HIGH_RISK_FAKE'
            ? 'High courier return & cancellation risk'
            : 'Flagged by Admin via Steadfast Courier Ratio Check';
        await blockCustomerPhone(
          currentPhoneDigits,
          reason,
          result?.customerName || initialCustomerName
        );
        showToast('Phone number added to blacklist', 'success');
      }
      // Re-fetch ratio data
      await handleCheck(currentPhoneDigits);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update blacklist status', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Safe phone resolution for display, copy, and messaging
  const resolvedPhone = String(result?.phone || phoneInput || '').trim();
  const resolvedMaskedPhone =
    result?.maskedPhone ||
    (resolvedPhone.length >= 7
      ? `${resolvedPhone.slice(0, 3)}****${resolvedPhone.slice(-4)}`
      : resolvedPhone);
  const displayPhone = showFullPhone ? resolvedPhone : resolvedMaskedPhone;

  // Extract delivered and cancelled percentages safely across backend schemas
  const deliveredPct = result
    ? Math.min(100, Math.max(0, Number(result.deliveredPercentage ?? result.successRatePercentage ?? 0)))
    : 0;
  const cancelledPct = result
    ? Math.min(
        100,
        Math.max(
          0,
          Number(
            result.cancelledPercentage ??
              (result.cancelledOrders != null && result.totalOrders
                ? Math.round((result.cancelledOrders / result.totalOrders) * 100)
                : 0)
          )
        )
      )
    : 0;
  const totalParcels = result ? Number(result.totalParcels ?? result.totalOrders ?? 0) : 0;
  const deliveredParcels = result ? Number(result.deliveredParcels ?? result.deliveredOrders ?? 0) : 0;
  const cancelledParcels = result
    ? Number(result.cancelledParcels ?? result.cancelledOrders ?? result.returnedOrders ?? 0)
    : 0;

  // SVG Gauge calculations
  // Half-circle arc from left (20, 80) to right (140, 80) with radius 60
  // Arc length = PI * 60 = 188.495
  const arcLength = 188.495;
  const deliveredDash = Math.min(arcLength, Math.max(0, (deliveredPct / 100) * arcLength));
  const cancelledDash = Math.min(arcLength, Math.max(0, (cancelledPct / 100) * arcLength));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl sm:rounded-3xl w-full max-w-lg overflow-hidden border border-slate-200/80 shadow-2xl shadow-slate-900/20 flex flex-col my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="flex items-center justify-between px-4 sm:px-6 pt-4 sm:pt-5 pb-3.5 sm:pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 border border-emerald-100/70 flex items-center justify-center p-1.5 sm:p-2 shrink-0 shadow-xs">
              <img
                src="/images/couriers/steadfast-icon.svg"
                alt="Steadfast"
                className="w-full h-full object-contain"
                onError={(e) => {
                  (e.currentTarget as HTMLElement).style.display = 'none';
                }}
              />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 leading-tight">
                Delivery Risk Check
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        {/* MODAL BODY */}
        <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto max-h-[85vh]">
          {/* SEARCH INPUT BAR */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleCheck(phoneInput);
            }}
            className="space-y-2"
          >
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Enter phone number (e.g. 01746802381)"
                  className="w-full bg-slate-50/70 border border-slate-200/90 rounded-xl pl-9 sm:pl-10 pr-3 sm:pr-3.5 py-2 sm:py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading || !phoneInput.trim()}
                className="px-3.5 sm:px-4 py-2 sm:py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors shrink-0"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Checking...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>Check</span>
                  </>
                )}
              </button>
            </div>

            {/* Quick Suggestions from Recent Orders */}
            {recentCustomerSuggestions.length > 0 && !hasSearched && (
              <div className="flex items-center gap-1.5 flex-wrap pt-1 text-[11px]">
                <span className="text-slate-400 font-medium">Recent Orders:</span>
                {recentCustomerSuggestions.map((c) => (
                  <button
                    key={c.phone}
                    type="button"
                    onClick={() => {
                      setPhoneInput(c.phone);
                      handleCheck(c.phone);
                    }}
                    className="px-2 py-0.5 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 rounded-lg text-[11px] transition-colors cursor-pointer"
                  >
                    {c.phone}
                  </button>
                ))}
              </div>
            )}
          </form>

          {/* ERROR ALERT */}
          {errorMessage && !isLoading && (
            <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold text-amber-950">Notice</p>
                <p className="text-amber-800 text-[11px]">{errorMessage}</p>
              </div>
            </div>
          )}

          {/* LOADING STATE */}
          {isLoading && (
            <div className="py-12 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mx-auto" />
              <p className="text-xs font-bold text-slate-800">
                Querying Steadfast Courier Database...
              </p>
              <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                Checking parcel delivery ratio, return history, and courier network reliability
              </p>
            </div>
          )}

          {/* RESULTS VIEW */}
          {!isLoading && hasSearched && result && (
            <div className="space-y-4">
              {/* RISK DECISION BANNER (IF AVAILABLE) */}
              {result.recommendation && (
                <div
                  className={`rounded-xl p-3 sm:p-3.5 border flex items-start gap-2.5 text-xs ${
                    result.isBlacklisted || result.decision === 'HIGH_RISK_FAKE'
                      ? 'bg-rose-50/90 border-rose-200/90 text-rose-950'
                      : result.decision === 'MODERATE_RISK'
                      ? 'bg-amber-50/90 border-amber-200/90 text-amber-950'
                      : 'bg-emerald-50/90 border-emerald-200/90 text-emerald-950'
                  }`}
                >
                  {result.isBlacklisted || result.decision === 'HIGH_RISK_FAKE' ? (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  ) : result.decision === 'MODERATE_RISK' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs sm:text-sm">
                        {result.decisionLabel ||
                          (result.isBlacklisted ? 'Blacklisted Customer' : 'Courier Verification')}
                      </span>
                      {result.source && (
                        <span className="text-[10px] font-semibold text-slate-500 bg-white/80 px-2 py-0.5 rounded-md border border-slate-200/60">
                          {result.source}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] sm:text-xs leading-relaxed opacity-90">
                      {result.recommendation}
                    </p>
                    {result.liveApiError && (
                      <p className="text-[10px] sm:text-[11px] leading-relaxed text-amber-800 bg-amber-50/90 border border-amber-200/70 rounded-lg px-2 py-1 mt-1">
                        Live Courier API Note: {result.liveApiError}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* MAIN CARD: GAUGE & METRICS */}
              <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 sm:p-6 shadow-xs space-y-4 sm:space-y-5">
                {/* 1. Phone Number Header (with toggle to unmask / copy) */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <span className="font-extrabold text-slate-900 text-base sm:text-xl tracking-tight truncate">
                      {displayPhone}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowFullPhone(!showFullPhone)}
                      className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition-colors shrink-0"
                      title={showFullPhone ? 'Mask phone number' : 'Show full phone number'}
                    >
                      {showFullPhone ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (resolvedPhone) {
                          try {
                            await navigator.clipboard.writeText(resolvedPhone);
                            showToast('Phone number copied!', 'success');
                          } catch {
                            showToast('Failed to copy phone number', 'error');
                          }
                        }
                      }}
                      className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition-colors shrink-0"
                      title="Copy Phone"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Courier Source Tag */}
                  <div
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold shrink-0 ${
                      result.isLiveSteadfastApi
                        ? 'bg-emerald-50 border-emerald-200/60 text-emerald-700'
                        : 'bg-amber-50 border-amber-200/70 text-amber-800'
                    }`}
                  >
                    {result.isLiveSteadfastApi ? (
                      <img
                        src="/images/couriers/steadfast-icon.svg"
                        alt=""
                        className="w-3.5 h-3.5 object-contain"
                      />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    )}
                    <span>{result.courier || (result.isLiveSteadfastApi ? 'Steadfast' : 'Store Order History')}</span>
                  </div>
                </div>

                {/* 2. GAUGE & METRICS */}
                <div className="flex items-center justify-start gap-3.5 sm:gap-8 pt-1 pb-1 sm:pb-2">
                  {/* Left: Semicircular Half-Circle Gauge */}
                  <div className="relative w-[120px] h-[68px] sm:w-[140px] sm:h-[78px] flex items-end justify-center shrink-0">
                    <svg viewBox="0 0 160 90" className="w-full h-full overflow-visible">
                      {/* Background Track */}
                      <path
                        d="M 20 80 A 60 60 0 0 1 140 80"
                        fill="none"
                        stroke="#e2e8f0"
                        strokeWidth="14"
                        strokeLinecap="round"
                      />

                      {/* Green Delivered Arc */}
                      <path
                        d="M 20 80 A 60 60 0 0 1 140 80"
                        fill="none"
                        stroke="#10b981"
                        strokeWidth="14"
                        strokeLinecap="round"
                        strokeDasharray={`${deliveredDash} ${arcLength}`}
                        className="transition-all duration-700 ease-out"
                      />

                      {/* Red Cancelled Arc (Tail Tip) */}
                      {cancelledPct > 0 && cancelledDash > 0 && (
                        <path
                          d="M 20 80 A 60 60 0 0 1 140 80"
                          fill="none"
                          stroke="#ef4444"
                          strokeWidth="14"
                          strokeLinecap="round"
                          strokeDasharray={`${cancelledDash} ${arcLength}`}
                          strokeDashoffset={`-${Math.max(0, arcLength - cancelledDash)}`}
                          className="transition-all duration-700 ease-out"
                        />
                      )}
                    </svg>

                    {/* Gauge Center Text */}
                    <div className="absolute inset-x-0 bottom-0 flex flex-col items-center justify-end pb-0.5 pointer-events-none">
                      <span className="text-lg sm:text-2xl font-extrabold text-[#10b981] leading-none">
                        {deliveredPct}%
                      </span>
                      <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 mt-0.5">
                        Delivered
                      </span>
                    </div>
                  </div>

                  {/* Right: Delivered & Cancelled Stats List */}
                  <div className="space-y-1.5 sm:space-y-2 min-w-0 flex-1">
                    {/* Row 1: Delivered */}
                    <div className="flex items-baseline gap-1 sm:gap-1.5 flex-wrap">
                      <span className="text-lg sm:text-2xl font-extrabold text-[#10b981] leading-none">
                        {deliveredPct}%
                      </span>
                      <span className="text-slate-600 font-medium text-xs sm:text-sm">
                        Delivered ·
                      </span>
                      <span className="text-[#047857] font-bold text-xs sm:text-sm whitespace-nowrap">
                        {deliveredParcels} parcels
                      </span>
                    </div>

                    {/* Row 2: Cancelled */}
                    <div className="flex items-baseline gap-1 sm:gap-1.5 flex-wrap">
                      <span className="text-lg sm:text-2xl font-extrabold text-[#ef4444] leading-none">
                        {cancelledPct}%
                      </span>
                      <span className="text-slate-600 font-medium text-xs sm:text-sm">
                        Cancelled ·
                      </span>
                      <span className="text-[#b91c1c] font-bold text-xs sm:text-sm whitespace-nowrap">
                        {cancelledParcels} parcels
                      </span>
                    </div>
                  </div>
                </div>

                {/* 3. PARCEL VOLUME & MERCHANT REPORTS */}
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3 pt-1">
                  {/* Left Card: PARCEL VOLUME */}
                  <div className="bg-[#e6f7ef] border border-emerald-200/70 rounded-xl p-3 sm:p-4.5 flex flex-col justify-between">
                    <div className="flex items-center gap-1.5 text-emerald-800">
                      <PackageCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.2] shrink-0" />
                      <span className="text-[10px] sm:text-[11px] font-bold tracking-wider uppercase text-emerald-800 truncate">
                        PARCEL VOLUME
                      </span>
                    </div>
                    <div className="mt-2 sm:mt-2.5">
                      <span className="text-xl sm:text-3xl font-extrabold text-[#064e3b] tracking-tight">
                        {totalParcels >= 50
                          ? '50+'
                          : totalParcels >= 25
                          ? '25+'
                          : totalParcels >= 10
                          ? '10+'
                          : totalParcels}
                      </span>
                    </div>
                  </div>

                  {/* Right Card: MERCHANT REPORTS */}
                  <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3 sm:p-4.5 flex flex-col justify-between">
                    <div className="flex items-center gap-1.5 text-slate-600">
                      <ShieldAlert className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.2] shrink-0 text-slate-500" />
                      <span className="text-[10px] sm:text-[11px] font-bold tracking-wider uppercase text-slate-500 truncate">
                        MERCHANT REPORTS
                      </span>
                    </div>
                    <div className="mt-2 sm:mt-2.5 flex items-center">
                      <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-slate-200/70 flex items-center justify-center">
                        <span className="text-base sm:text-2xl font-extrabold text-red-700 leading-none">
                          {Array.isArray(result.merchantReports)
                            ? result.merchantReports.length
                            : 0}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* LIST OF MERCHANT REPORTS (IF ANY EXIST) */}
              {Array.isArray(result.merchantReports) && result.merchantReports.length > 0 && (
                <div className="bg-rose-50/80 border border-rose-200/90 rounded-xl p-3 sm:p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span className="text-xs font-bold text-rose-950">
                        {result.merchantReports.length} Merchant{' '}
                        {result.merchantReports.length === 1 ? 'Report' : 'Reports'} in Courier
                        Network
                      </span>
                    </div>
                    <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full border border-rose-200/80">
                      Reported by Merchants
                    </span>
                  </div>

                  <div className="space-y-1.5 pt-0.5">
                    {result.merchantReports.map((rep: any, idx: number) => (
                      <div
                        key={rep?.id || idx}
                        className="bg-white/90 border border-rose-200/70 rounded-xl p-3 text-[11px] text-slate-700 space-y-1 shadow-2xs"
                      >
                        <div className="flex items-center justify-between">
                          <strong className="text-rose-900 font-bold">
                            ⚠️ {rep?.title || 'Courier Alert'}
                          </strong>
                          <span className="text-[10px] text-slate-400 font-medium">
                            {rep?.sourceCourier || 'Courier Network'}
                          </span>
                        </div>
                        {rep?.comment && (
                          <p className="text-slate-600 text-[10px] leading-relaxed">
                            {rep.comment}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* EMPTY / NOT SEARCHED STATE */}
          {!isLoading && !hasSearched && (
            <div className="py-8 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-100">
                <ShieldCheck className="w-6 h-6 stroke-[2]" />
              </div>
              <h4 className="text-sm font-bold text-slate-800">
                Delivery Risk Check
              </h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                Enter any customer phone number to verify their official parcel delivery success rate
                across Steadfast courier network before confirming Cash on Delivery.
              </p>
            </div>
          )}

          {/* SEARCHED BUT NO RESULTS */}
          {!isLoading && hasSearched && !result && !errorMessage && (
            <div className="py-8 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto border border-slate-200">
                <ShieldAlert className="w-6 h-6 stroke-[2]" />
              </div>
              <h4 className="text-sm font-bold text-slate-800">
                No Courier Records Found
              </h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                Could not find any parcel delivery history for this phone number.
              </p>
            </div>
          )}
        </div>

        {/* MODAL FOOTER */}
        <div className="flex items-center justify-between gap-2 px-3.5 sm:px-6 py-3 sm:py-4 border-t border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-1.5 sm:gap-2">
            {resolvedPhone && (
              <>
                {formatBdPhoneForWhatsApp(resolvedPhone) && (
                  <a
                    href={`https://wa.me/${formatBdPhoneForWhatsApp(resolvedPhone)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-emerald-700 text-xs font-medium flex items-center gap-1 sm:gap-1.5 transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                    <span>WhatsApp</span>
                  </a>
                )}

                {canManageBlacklist && (
                  <button
                    type="button"
                    onClick={handleToggleBlacklist}
                    disabled={actionLoading || !currentPhoneDigits}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                      isCurrentPhoneBlacklisted
                        ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Ban className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isCurrentPhoneBlacklisted ? 'Unblock' : 'Block'}
                      <span className="hidden sm:inline"> Phone</span>
                    </span>
                  </button>
                )}
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center min-w-[80px] px-[15px] py-[9px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[13px] sm:text-sm font-semibold transition-colors cursor-pointer shrink-0"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useState, useEffect, useRef } from 'react';
import { useShop } from '../../context/ShopContext';
import {
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  KeyRound,
  RefreshCw,
} from 'lucide-react';

export const ResetPasswordPage: React.FC = () => {
  const { verifyResetToken, resetPasswordWithToken, setActiveTab } = useShop();

  // URL token parsing
  const [token, setToken] = useState<string>('');
  const [tokenStatus, setTokenStatus] = useState<'verifying' | 'valid' | 'invalid'>('verifying');
  const [userEmail, setUserEmail] = useState<string>('');
  const [userName, setUserName] = useState<string>('');
  const [tokenError, setTokenError] = useState<string>('');

  // Form states
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const hasVerifiedRef = useRef(false);

  // Auto-scroll to center card on mobile when page loads or state changes
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    const timer = setTimeout(() => {
      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (tokenStatus === 'valid' || tokenStatus === 'invalid' || isSuccess) {
      const timer = setTimeout(() => {
        cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [tokenStatus, isSuccess]);

  // Extract and verify token on mount (run strictly once)
  useEffect(() => {
    if (hasVerifiedRef.current || isSuccess) return;
    hasVerifiedRef.current = true;

    try {
      const params = new URLSearchParams(window.location.search);
      const urlToken =
        params.get('token') ||
        params.get('reset-token') ||
        params.get('resetToken') ||
        '';

      if (!urlToken) {
        setTokenStatus('invalid');
        setTokenError('No password reset token found in the URL. Please request a new link.');
        return;
      }

      setToken(urlToken);

      // Verify token with backend
      verifyResetToken(urlToken).then((result) => {
        if (result.valid) {
          setTokenStatus('valid');
          setUserEmail(result.maskedEmail || result.email || '');
          setUserName(result.name || 'Valued Customer');
        } else {
          setTokenStatus('invalid');
          setTokenError(result.error || 'This password reset link is invalid or has expired.');
        }
      });
    } catch {
      setTokenStatus('invalid');
      setTokenError('Failed to parse reset link. Please try again.');
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Password Strength Calculation
  const calculateStrength = (pwd: string) => {
    let score = 0;
    if (pwd.length >= 8) score += 1;
    if (/[A-Z]/.test(pwd)) score += 1;
    if (/[0-9]/.test(pwd)) score += 1;
    if (/[^A-Za-z0-9]/.test(pwd)) score += 1;
    return score;
  };

  const strength = calculateStrength(newPassword);
  const getStrengthText = () => {
    if (!newPassword) return '';
    if (strength <= 1) return 'Weak';
    if (strength === 2 || strength === 3) return 'Medium';
    return 'Strong';
  };
  const getStrengthColor = () => {
    if (strength <= 1) return 'bg-rose-500';
    if (strength === 2 || strength === 3) return 'bg-amber-500';
    return 'bg-emerald-500';
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!newPassword) {
      setFormError('Please enter a new password.');
      return;
    }

    if (newPassword.length < 8) {
      setFormError('Password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setFormError('Passwords do not match. Please re-enter.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await resetPasswordWithToken(token, newPassword);
      if (res.success) {
        setIsSuccess(true);
        setTokenStatus('valid');
        // Clean URL to prevent re-verification of the consumed token
        try {
          const url = new URL(window.location.href);
          url.searchParams.delete('token');
          url.searchParams.delete('reset-token');
          url.searchParams.delete('resetToken');
          window.history.replaceState(window.history.state, '', url.toString());
        } catch {}
      } else {
        setFormError(res.message || 'Failed to reset password. The link might have expired.');
      }
    } catch {
      setFormError('A server error occurred. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center py-8 sm:py-12 bg-slate-50 min-h-[calc(100vh-160px)]">
      <div className="max-w-[1320px] mx-auto w-full px-3 sm:px-4 flex items-center justify-center">
        <div ref={cardRef} className="w-full max-w-md bg-white rounded-2xl shadow-[0_0_25px_rgba(37,99,235,0.08)] border border-blue-200 p-5 sm:p-8 relative">
        {/* State 1: Verifying Token */}
        {tokenStatus === 'verifying' && !isSuccess && (
          <div className="text-center py-10 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto">
              <RefreshCw className="w-6 h-6 animate-spin" />
            </div>
            <h2 className="text-lg font-bold text-slate-800">Verifying Security Link...</h2>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              Checking your password reset token. Please wait a moment.
            </p>
          </div>
        )}

        {/* State 2: Invalid or Expired Token */}
        {tokenStatus === 'invalid' && !isSuccess && (
          <div className="text-center py-4 space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">Link Expired or Invalid</h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed px-2">
                {tokenError || 'This password reset link is invalid or has expired for your security (valid for 60 minutes).'}
              </p>
            </div>
            <div className="pt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('login')}
                className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all shadow-md shadow-blue-600/20 active:scale-95 cursor-pointer flex items-center justify-center gap-2 text-sm"
              >
                <span>Request New Reset Link</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className="w-full h-10 text-slate-600 hover:text-slate-900 text-xs font-semibold rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Back to Homepage
              </button>
            </div>
          </div>
        )}

        {/* State 3: Token is Valid & Ready to Reset */}
        {tokenStatus === 'valid' && !isSuccess && (
          <div className="space-y-6">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto shadow-xs">
                <KeyRound className="w-6 h-6" />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Set New Password</h1>
              <p className="text-xs sm:text-[13px] text-slate-500 leading-relaxed">
                Choose a strong new password for your account{' '}
                {userEmail && <span className="font-semibold text-slate-700">({userEmail})</span>}.
              </p>
            </div>

            <form onSubmit={handleReset} className="space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800 font-medium animate-fade-in">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="flex-1 leading-relaxed">{formError}</div>
                </div>
              )}

              {/* New Password */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="At least 8 characters"
                    className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all"
                    required
                    minLength={8}
                    autoComplete="new-password"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Password Strength Meter */}
                {newPassword && (
                  <div className="mt-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-500">Strength:</span>
                      <span className={strength <= 1 ? 'text-rose-600' : strength <= 3 ? 'text-amber-600' : 'text-emerald-600'}>
                        {getStrengthText()}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden flex gap-1">
                      <div className={`h-full rounded-full transition-all flex-1 ${strength >= 1 ? getStrengthColor() : 'bg-slate-200'}`} />
                      <div className={`h-full rounded-full transition-all flex-1 ${strength >= 2 ? getStrengthColor() : 'bg-slate-200'}`} />
                      <div className={`h-full rounded-full transition-all flex-1 ${strength >= 3 ? getStrengthColor() : 'bg-slate-200'}`} />
                      <div className={`h-full rounded-full transition-all flex-1 ${strength >= 4 ? getStrengthColor() : 'bg-slate-200'}`} />
                    </div>
                  </div>
                )}
              </div>

              {/* Confirm Password */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Repeat new password"
                    className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all"
                    required
                    minLength={8}
                    autoComplete="new-password"
                  />
                  <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all shadow-md shadow-blue-600/20 active:scale-95 cursor-pointer flex items-center justify-center gap-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed mt-2"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Updating Password...</span>
                  </>
                ) : (
                  <span>Reset Password</span>
                )}
              </button>
            </form>
          </div>
        )}

        {/* State 4: Password Successfully Reset */}
        {isSuccess && (
          <div className="text-center py-4 space-y-4 animate-fade-in">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">Password Reset Complete!</h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed px-2">
                Your account password has been updated securely. You can now sign in with your new password.
              </p>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('login')}
                className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all shadow-md shadow-blue-600/20 active:scale-95 cursor-pointer flex items-center justify-center gap-2 text-sm"
              >
                <span>Sign In Now</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};

export default ResetPasswordPage;

import React, { useState, useEffect, useRef } from 'react';
import { useShop } from '../../context/ShopContext';
import { motion, AnimatePresence } from 'motion/react';
import {
  User,
  Lock,
  Mail,
  Phone,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowLeft,
  Key,
  RefreshCw,
} from 'lucide-react';

export const AuthPage: React.FC = () => {
  const {
    authenticateUser,
    registerUser,
    requestPasswordReset,
    sendVerificationCode,
    verifyVerificationCode,
    setActiveTab,
    activeTab,
    customers,
    registeredUsers,
    settings,
    user,
    showToast,
  } = useShop();

  const isRegisterMode = activeTab === 'register' || activeTab === 'signup';
  const mode: 'login' | 'register' = isRegisterMode ? 'register' : 'login';

  const [direction, setDirection] = useState<number>(isRegisterMode ? 1 : -1);
  const prevModeRef = useRef<'login' | 'register'>(mode);

  // Sync mode changes from outside (e.g. browser back/forward buttons or header navigation)
  useEffect(() => {
    if (prevModeRef.current !== mode) {
      setDirection(mode === 'register' ? 1 : -1);
      prevModeRef.current = mode;
    }
  }, [mode]);

  // Initial scroll to top on first mount
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const cardRef = useRef<HTMLDivElement>(null);

  // ==================== LOGIN STATES ====================
  const [loginEmailOrPhone, setLoginEmailOrPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginShowPassword, setLoginShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoginSubmitting, setIsLoginSubmitting] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // ==================== FORGOT PASSWORD STATES ====================
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [forgotPasswordStep, setForgotPasswordStep] = useState<'email' | 'link-sent'>('email');
  const [resetEmail, setResetEmail] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [sentTargetMasked, setSentTargetMasked] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // ==================== REGISTER STATES ====================
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regShowPassword, setRegShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [regError, setRegError] = useState<string | null>(null);
  const [isRegSubmitting, setIsRegSubmitting] = useState(false);

  // ==================== OTP VERIFICATION STATES ====================
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);
  const [debugVerificationCode, setDebugVerificationCode] = useState<string | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  // Cooldown countdown for resend link
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Handle switching tabs smoothly without full page reloads
  const handleSwitchMode = (targetMode: 'login' | 'register') => {
    if (targetMode === mode) return;
    setDirection(targetMode === 'register' ? 1 : -1);
    setActiveTab(targetMode);
  };

  // ==================== LOGIN SUBMIT ====================
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    const identifier = loginEmailOrPhone.trim();
    if (!identifier) {
      setLoginError('Please enter your email address');
      return;
    }

    if (!loginPassword) {
      setLoginError('Please enter your account password');
      return;
    }

    setIsLoginSubmitting(true);
    try {
      const res = await authenticateUser(identifier, loginPassword);
      if (res.success) {
        setActiveTab('customer');
      } else {
        setLoginError(res.message || 'Invalid email or password. Please try again.');
      }
    } catch {
      setLoginError('An unexpected error occurred. Please try again.');
    } finally {
      setIsLoginSubmitting(false);
    }
  };

  // ==================== FORGOT PASSWORD SUBMIT ====================
  const resetForgotPasswordState = () => {
    setIsForgotPassword(false);
    setForgotPasswordStep('email');
    setResetEmail('');
    setLoginError(null);
    setSentTargetMasked('');
    setResendCooldown(0);
  };

  const handleSendResetLink = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoginError(null);

    const target = (resetEmail || loginEmailOrPhone).trim();
    if (!target) {
      setLoginError('Please enter your registered email address or phone number');
      return;
    }

    setIsSendingReset(true);
    try {
      const res = await requestPasswordReset(target);
      if (res.success) {
        setSentTargetMasked((res as any).maskedTarget || res.targetMasked || target);
        setForgotPasswordStep('link-sent');
        setResendCooldown(60);
        showToast('Password reset link sent to your email.', 'success');
      } else {
        setLoginError(res.message || 'Could not find an account with that email or phone.');
      }
    } catch {
      setLoginError('An unexpected error occurred while sending the reset link. Please try again.');
    } finally {
      setIsSendingReset(false);
    }
  };

  // ==================== REGISTER SUBMIT ====================
  const emailValid = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(regEmail.trim());

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);

    const cleanName = regName.trim();
    if (!cleanName) {
      setRegError('Please enter your full name');
      return;
    }

    const cleanEmail = regEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setRegError('Please enter your email address');
      return;
    }

    if (!emailValid) {
      setRegError('Please enter a valid email address (e.g. yourname@example.com)');
      return;
    }

    if (regPhone.trim()) {
      const phoneDigits = regPhone.trim().replace(/\D/g, '');
      if (phoneDigits.length !== 11 || !/^01[3-9]\d{8}$/.test(phoneDigits)) {
        setRegError('Please enter a valid 11-digit Bangladeshi phone number (e.g., 017xxxxxxxx)');
        return;
      }
    }

    if (!regPassword) {
      setRegError('Please create a secure password');
      return;
    }

    if (regPassword.length < 8) {
      setRegError('Password must be at least 8 characters long');
      return;
    }

    if (!agreeTerms) {
      setRegError('Please agree to the Terms of Service & Privacy Policy');
      return;
    }

    // Check if account already exists
    const existingEmailUser =
      registeredUsers.find((u) => u.email.toLowerCase() === cleanEmail) ||
      customers.find((c) => c.email && c.email.toLowerCase() === cleanEmail);

    if (existingEmailUser) {
      setRegError('An account with this email address already exists. Please Sign In instead.');
      return;
    }

    setIsRegSubmitting(true);
    try {
      const res = await registerUser(cleanName, cleanEmail, regPhone.trim(), regPassword);
      if (res.success) {
        setActiveTab('customer');
      } else {
        setRegError(res.message || 'Failed to create account. Please try again.');
      }
    } catch {
      setRegError('An unexpected error occurred while creating your account. Please try again.');
    } finally {
      setIsRegSubmitting(false);
    }
  };

  // ==================== OTP VERIFICATION SUBMIT ====================
  const handleVerifyAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerificationError(null);

    const cleanCode = verificationCode.trim();
    if (!cleanCode || cleanCode.length !== 6) {
      setVerificationError('Please enter the 6-digit verification code.');
      return;
    }

    setIsVerifyingCode(true);
    try {
      const verRes = await verifyVerificationCode(regEmail, cleanCode);
      if (verRes.success) {
        const regRes = await registerUser(regName, regEmail, regPhone, regPassword);
        if (regRes.success) {
          setActiveTab('customer');
        } else {
          setVerificationError(regRes.message);
        }
      } else {
        setVerificationError(verRes.message || 'Invalid or expired verification code.');
      }
    } catch {
      setVerificationError('Verification failed. Please try again.');
    } finally {
      setIsVerifyingCode(false);
    }
  };

  const handleResendCode = async () => {
    setVerificationError(null);
    setIsSendingCode(true);
    try {
      const res = await sendVerificationCode(regEmail, regName, regPhone);
      if (res.success) {
        showToast('A new 6-digit verification code has been sent to your email.', 'success');
        if (res.debugCode) setDebugVerificationCode(res.debugCode);
      } else {
        setVerificationError(res.message || 'Failed to resend code.');
      }
    } catch {
      setVerificationError('Could not send code. Please try again.');
    } finally {
      setIsSendingCode(false);
    }
  };

  // If already logged in, show status card
  if (user) {
    return (
      <div className="min-h-[calc(100vh-160px)] bg-gradient-to-b from-slate-50 via-white to-blue-50/30 py-8 sm:py-12 flex items-center justify-center">
        <div className="max-w-[1320px] mx-auto w-full px-3 sm:px-4 flex items-center justify-center">
          <div className="max-w-[460px] w-full bg-white rounded-2xl sm:rounded-3xl border border-blue-200 shadow-[0_0_25px_rgba(37,99,235,0.08)] p-6 sm:p-9 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto border border-blue-200 font-bold text-2xl shadow-xs">
              {user.name ? user.name.charAt(0).toUpperCase() : <User className="w-8 h-8" />}
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Already Signed In</h2>
              <p className="text-sm text-slate-500 mt-1">
                You are logged in as <span className="font-semibold text-slate-800">{user.name}</span> ({user.email || user.phone})
              </p>
            </div>
            <div className="pt-2 space-y-2.5">
              <button
                onClick={() => setActiveTab('customer')}
                className="w-full h-11 sm:h-[46px] bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all shadow-md active:scale-95 cursor-pointer flex items-center justify-center gap-2 text-sm"
              >
                <span>Go to My Account</span>
              </button>
              <button
                onClick={() => setActiveTab('home')}
                className="w-full h-11 sm:h-[46px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl transition-all active:scale-95 cursor-pointer text-sm"
              >
                Continue Shopping
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-160px)] bg-gradient-to-b from-slate-50 via-white to-blue-50/30 py-6 sm:py-12 flex items-center justify-center relative">
      <div className="max-w-[1320px] mx-auto w-full px-3 sm:px-4 flex items-center justify-center">
        {/* Persistent Container Card: Never unmounts or jumps when switching between Sign In and Create Account */}
        <div
          ref={cardRef}
          className="max-w-[465px] w-full bg-white rounded-2xl sm:rounded-3xl border border-blue-200 shadow-[0_0_25px_rgba(37,99,235,0.08)] p-5 sm:p-9 relative overflow-hidden"
        >
          {/* Subtle Ambient Decorative Glows */}
          <div className="absolute -top-24 -right-24 w-56 h-56 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -left-24 w-56 h-56 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

          {/* Back Link (only in Forgot Password flow) */}
          {isForgotPassword && (
            <button
              onClick={resetForgotPasswordState}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 mb-5 transition-colors cursor-pointer group"
            >
              <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
              <span>Back to Sign In</span>
            </button>
          )}

          {/* Back Link (only in OTP Verification flow) */}
          {isVerifying && (
            <button
              onClick={() => setIsVerifying(false)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 mb-5 transition-colors cursor-pointer group"
            >
              <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
              <span>Back to Registration</span>
            </button>
          )}

          {/* FORGOT PASSWORD FLOW */}
          {isForgotPassword ? (
            <div>
              {forgotPasswordStep === 'email' && (
                <div className="space-y-5 animate-fade-in">
                  <div className="text-center space-y-2">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-600 flex items-center justify-center mx-auto shadow-xs">
                      <Key className="w-6 h-6" />
                    </div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Forgot Password?</h1>
                    <p className="text-xs sm:text-[13px] text-slate-500 leading-relaxed px-2">
                      Enter your registered email address or phone number. We&apos;ll send you a secure link to reset your password.
                    </p>
                  </div>

                  <form onSubmit={handleSendResetLink} className="space-y-4 pt-1">
                    {loginError && (
                      <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800 font-medium animate-fade-in">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div className="flex-1 leading-relaxed">{loginError}</div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Registered Email or Phone
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={resetEmail}
                          onChange={(e) => {
                            setResetEmail(e.target.value);
                            if (loginError) setLoginError(null);
                          }}
                          placeholder="name@example.com or 017XXXXXXXX"
                          className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all"
                          required
                        />
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isSendingReset}
                      className="w-full h-11 sm:h-[46px] bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold rounded-xl transition-all shadow-md shadow-blue-600/20 active:scale-95 cursor-pointer flex items-center justify-center gap-2 text-sm"
                    >
                      {isSendingReset ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Sending Reset Link...</span>
                        </>
                      ) : (
                        <span>Send Password Reset Link</span>
                      )}
                    </button>
                  </form>
                </div>
              )}

              {forgotPasswordStep === 'link-sent' && (
                <div className="space-y-5 animate-fade-in text-center py-2">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
                    <Mail className="w-7 h-7" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Check Your Email</h2>
                    <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed max-w-sm mx-auto">
                      We sent a secure password reset link to{' '}
                      <span className="font-bold text-slate-900">{sentTargetMasked || resetEmail}</span>. Click the link in the email to set a new password.
                    </p>
                  </div>

                  <div className="pt-2 flex flex-col gap-2.5">
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || isSendingReset}
                      onClick={() => handleSendResetLink()}
                      className="w-full h-11 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-2 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSendingReset ? 'animate-spin' : ''}`} />
                      <span>
                        {resendCooldown > 0
                          ? `Resend Link in ${resendCooldown}s`
                          : isSendingReset
                            ? 'Sending...'
                            : 'Resend Reset Link'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={resetForgotPasswordState}
                      className="w-full h-10 text-blue-600 hover:text-blue-700 text-xs font-bold rounded-xl hover:bg-blue-50 transition-colors cursor-pointer"
                    >
                      Back to Sign In
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : isVerifying ? (
            /* EMAIL OTP VERIFICATION SCREEN */
            <div className="space-y-5 animate-fade-in">
              <div className="text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-blue-500/15 border border-blue-500/30 text-blue-600 flex items-center justify-center mx-auto shadow-xs">
                  <Mail className="w-6 h-6" />
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Verify Your Email</h1>
                <p className="text-xs sm:text-[13px] text-slate-500 leading-relaxed px-2">
                  We sent a 6-digit confirmation code to <span className="font-bold text-slate-800">{regEmail}</span>.
                </p>
              </div>

              {verificationError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800 font-medium animate-fade-in">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="flex-1 leading-relaxed">{verificationError}</div>
                </div>
              )}

              {debugVerificationCode && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 font-medium flex items-center justify-between">
                  <span>Test Code: <strong className="text-sm">{debugVerificationCode}</strong></span>
                  <button
                    type="button"
                    onClick={() => setVerificationCode(debugVerificationCode)}
                    className="underline text-amber-900 hover:text-amber-950 font-bold text-xs"
                  >
                    Auto Fill
                  </button>
                </div>
              )}

              <form onSubmit={handleVerifyAndRegister} className="space-y-4 pt-1">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 text-center">
                    6-Digit Verification Code
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={verificationCode}
                    onChange={(e) => {
                      setVerificationCode(e.target.value.replace(/\D/g, ''));
                      if (verificationError) setVerificationError(null);
                    }}
                    placeholder="123456"
                    className="w-full h-12 text-center text-xl font-bold tracking-[0.3em] rounded-xl border border-slate-300 text-slate-900 placeholder:text-slate-300 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all tabular-nums"
                    autoFocus
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={isVerifyingCode}
                  className="w-full h-11 sm:h-[46px] bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold rounded-xl transition-all shadow-md shadow-blue-600/20 active:scale-95 cursor-pointer flex items-center justify-center gap-2 text-sm"
                >
                  {isVerifyingCode ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <span>Verify & Complete Registration</span>
                  )}
                </button>

                <div className="text-center pt-2">
                  <button
                    type="button"
                    disabled={isSendingCode}
                    onClick={handleResendCode}
                    className="text-xs text-slate-500 hover:text-blue-600 font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isSendingCode ? 'Sending code...' : 'Didn’t receive the code? Resend'}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            /* MAIN AUTH TABBED FLOW (SIGN IN / CREATE ACCOUNT) */
            <div>
              {/* Header: Placed back at the top of the card as it originally was */}
              <div className="text-center mb-6">
                <AnimatePresence mode="wait" initial={false}>
                  {mode === 'login' ? (
                    <motion.div
                      key="header-login"
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                    >
                      <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                        Welcome Back
                      </h1>
                      <p className="text-xs sm:text-[13px] text-slate-500 mt-1">
                        Sign in to access your orders, saved addresses & wishlist
                      </p>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="header-register"
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                    >
                      <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                        Create an Account
                      </h1>
                      <p className="text-xs sm:text-[13px] text-slate-500 mt-1">
                        Join {settings?.storeName || 'UniqDrop'} for member discounts & express checkout
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Segmented Tab Switcher: Placed below Header with calibrated button height */}
              <div className="relative flex bg-slate-100 p-1 rounded-xl mb-6 select-none">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('login')}
                  className={`relative flex-1 h-[38px] sm:h-10 text-xs font-bold rounded-lg transition-colors duration-200 z-10 cursor-pointer flex items-center justify-center text-center ${mode === 'login' ? 'text-blue-600' : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  {mode === 'login' && (
                    <motion.div
                      layoutId="authSegmentedPill"
                      className="absolute inset-0 bg-white rounded-lg shadow-2xs pointer-events-none"
                      transition={{
                        type: 'spring',
                        stiffness: 450,
                        damping: 35,
                      }}
                    />
                  )}
                  <span className="relative z-10">Sign In</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSwitchMode('register')}
                  className={`relative flex-1 h-[38px] sm:h-10 text-xs font-bold rounded-lg transition-colors duration-200 z-10 cursor-pointer flex items-center justify-center text-center ${mode === 'register' ? 'text-blue-600' : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  {mode === 'register' && (
                    <motion.div
                      layoutId="authSegmentedPill"
                      className="absolute inset-0 bg-white rounded-lg shadow-2xs pointer-events-none"
                      transition={{
                        type: 'spring',
                        stiffness: 450,
                        damping: 35,
                      }}
                    />
                  )}
                  <span className="relative z-10">Create Account</span>
                </button>
              </div>

              {/* Smooth Left-to-Right Animated Form Switcher (with padding to prevent active focus rings & shadows from being clipped) */}
              <div className="relative overflow-hidden -mx-2.5 px-2.5 -my-2.5 py-2.5">
                <AnimatePresence mode="wait" custom={direction} initial={false}>
                  {mode === 'login' ? (
                    <motion.div
                      key="login-view"
                      custom={direction}
                      variants={{
                        enter: (dir: number) => ({
                          x: dir > 0 ? -24 : 24,
                          opacity: 0,
                        }),
                        center: {
                          x: 0,
                          opacity: 1,
                        },
                        exit: (dir: number) => ({
                          x: dir > 0 ? 24 : -24,
                          opacity: 0,
                        }),
                      }}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{
                        x: { type: 'spring', stiffness: 380, damping: 32 },
                        opacity: { duration: 0.22, ease: 'easeOut' },
                      }}
                    >
                      {/* Error Message */}
                      {loginError && (
                        <div className="p-3 mb-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800 font-medium animate-fade-in">
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <div className="flex-1 leading-relaxed">{loginError}</div>
                        </div>
                      )}

                      {/* Login Form */}
                      <form onSubmit={handleLoginSubmit} className="space-y-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            Email or Phone Number
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              name="email"
                              autoComplete="username"
                              value={loginEmailOrPhone}
                              onChange={(e) => {
                                setLoginEmailOrPhone(e.target.value);
                                if (loginError) setLoginError(null);
                              }}
                              placeholder="Enter your email or phone number"
                              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all"
                              required
                            />
                            <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="block text-xs font-bold text-slate-700">
                              Password
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setResetEmail(loginEmailOrPhone.trim());
                                setIsForgotPassword(true);
                                setForgotPasswordStep('email');
                                setLoginError(null);
                              }}
                              className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                            >
                              Forgot Password?
                            </button>
                          </div>
                          <div className="relative">
                            <input
                              type={loginShowPassword ? 'text' : 'password'}
                              name="password"
                              autoComplete="current-password"
                              value={loginPassword}
                              onChange={(e) => {
                                setLoginPassword(e.target.value);
                                if (loginError) setLoginError(null);
                              }}
                              placeholder="Enter your account password"
                              className="w-full h-11 pl-10 pr-11 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all"
                              required
                            />
                            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                            <button
                              type="button"
                              onClick={() => setLoginShowPassword(!loginShowPassword)}
                              className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                              aria-label={loginShowPassword ? 'Hide password' : 'Show password'}
                            >
                              {loginShowPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-0.5">
                          <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={rememberMe}
                              onChange={(e) => setRememberMe(e.target.checked)}
                              className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
                            />
                            <span className="text-xs text-slate-600 font-medium">Remember me</span>
                          </label>
                        </div>

                        <button
                          type="submit"
                          disabled={isLoginSubmitting}
                          className="w-full h-11 sm:h-[46px] bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold rounded-xl transition-all shadow-md shadow-blue-600/20 active:scale-95 cursor-pointer flex items-center justify-center gap-2 text-sm mt-2"
                        >
                          {isLoginSubmitting ? (
                            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <span>Log In</span>
                          )}
                        </button>
                      </form>

                      {/* Bottom Switch Link */}
                      <div className="mt-6 pt-5 border-t border-slate-100 text-center">
                        <p className="text-xs text-slate-600">
                          Don&apos;t have an account yet?{' '}
                          <button
                            type="button"
                            onClick={() => handleSwitchMode('register')}
                            className="font-bold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer ml-1"
                          >
                            Create an Account
                          </button>
                        </p>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="register-view"
                      custom={direction}
                      variants={{
                        enter: (dir: number) => ({
                          x: dir > 0 ? 24 : -24,
                          opacity: 0,
                        }),
                        center: {
                          x: 0,
                          opacity: 1,
                        },
                        exit: (dir: number) => ({
                          x: dir > 0 ? -24 : 24,
                          opacity: 0,
                        }),
                      }}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{
                        x: { type: 'spring', stiffness: 380, damping: 32 },
                        opacity: { duration: 0.22, ease: 'easeOut' },
                      }}
                    >
                      {/* Error Message */}
                      {regError && (
                        <div className="p-3 mb-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800 font-medium animate-fade-in">
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <div className="flex-1 leading-relaxed">{regError}</div>
                        </div>
                      )}

                      {/* Register Form */}
                      <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            Full Name <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              value={regName}
                              onChange={(e) => {
                                setRegName(e.target.value);
                                if (regError) setRegError(null);
                              }}
                              placeholder="Enter your full name"
                              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all"
                              required
                            />
                            <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            Email Address <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type="email"
                              value={regEmail}
                              onChange={(e) => {
                                setRegEmail(e.target.value);
                                if (regError) setRegError(null);
                              }}
                              placeholder="Enter your email address"
                              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all"
                              required
                            />
                            <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            Phone Number <span className="text-slate-400 font-normal">(Optional)</span>
                          </label>
                          <div className="relative">
                            <input
                              type="tel"
                              value={regPhone}
                              onChange={(e) => {
                                setRegPhone(e.target.value);
                                if (regError) setRegError(null);
                              }}
                              placeholder="017XXXXXXXX"
                              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all tabular-nums"
                            />
                            <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            Password <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type={regShowPassword ? 'text' : 'password'}
                              value={regPassword}
                              onChange={(e) => {
                                setRegPassword(e.target.value);
                                if (regError) setRegError(null);
                              }}
                              placeholder="At least 8 characters"
                              className="w-full h-11 pl-10 pr-11 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all"
                              required
                              minLength={8}
                            />
                            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                            <button
                              type="button"
                              onClick={() => setRegShowPassword(!regShowPassword)}
                              className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                              aria-label={regShowPassword ? 'Hide password' : 'Show password'}
                            >
                              {regShowPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <div className="pt-1">
                          <label className="flex items-start gap-2.5 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={agreeTerms}
                              onChange={(e) => setAgreeTerms(e.target.checked)}
                              className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer mt-0.5"
                            />
                            <span className="text-xs text-slate-600 leading-relaxed">
                              I agree to the{' '}
                              <button
                                type="button"
                                onClick={() => setActiveTab('terms-conditions')}
                                className="text-blue-600 hover:underline font-semibold cursor-pointer"
                              >
                                Terms and Conditions
                              </button>
                            </span>
                          </label>
                        </div>

                        <button
                          type="submit"
                          disabled={isRegSubmitting}
                          className="w-full h-11 sm:h-[46px] bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold rounded-xl transition-all shadow-md shadow-blue-600/20 active:scale-95 cursor-pointer flex items-center justify-center gap-2 text-sm mt-3"
                        >
                          {isRegSubmitting ? (
                            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <span>Create Account</span>
                          )}
                        </button>
                      </form>

                      {/* Bottom Switch Link */}
                      <div className="mt-6 pt-5 border-t border-slate-100 text-center">
                        <p className="text-xs text-slate-600">
                          Already have an account?{' '}
                          <button
                            type="button"
                            onClick={() => handleSwitchMode('login')}
                            className="font-bold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer ml-1"
                          >
                            Sign In
                          </button>
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

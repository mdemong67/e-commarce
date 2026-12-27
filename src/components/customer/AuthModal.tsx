import React, { useState } from 'react';
import { useShop } from '../../context/ShopContext';
import { X, User, Lock, Mail, Phone, ArrowRight, Sparkles, Eye, EyeOff, AlertCircle, ArrowLeft, CheckCircle, Key, RefreshCw } from 'lucide-react';

export const AuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    setIsAuthModalOpen,
    registerUser,
    authenticateUser,
    sendVerificationCode,
    verifyVerificationCode,
    requestPasswordReset,
    setActiveTab,
    customers,
    registeredUsers,
    updateCustomer,
    settings,
  } = useShop();

  const [isSignUp, setIsSignUp] = useState(false);

  // Normal login/signup states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Email verification states
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);
  const [debugVerificationCode, setDebugVerificationCode] = useState<string | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  // Forgot Password states
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [forgotPasswordStep, setForgotPasswordStep] = useState<'email' | 'link-sent'>('email');
  const [resetEmail, setResetEmail] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [sentTargetMasked, setSentTargetMasked] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  if (!isAuthModalOpen) return null;

  // Validation rules check for Password in Signup
  const emailValid = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email.trim());
  const resetEmailValid = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(resetEmail.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (isSignUp) {
      if (!name.trim()) {
        setFormError('Please enter your full name');
        return;
      }

      if (!email.trim()) {
        setFormError('Please enter your email address');
        return;
      }

      if (!emailValid) {
        setFormError('Please enter a valid email address (e.g. name@example.com)');
        return;
      }

      if (!password) {
        setFormError('Please enter your password');
        return;
      }

      if (password.length < 8) {
        setFormError('Password must be at least 8 characters long');
        return;
      }

      if (phone.trim()) {
        setPhoneTouched(true);
        const phoneDigits = phone.trim().replace(/\D/g, '');
        if (phoneDigits.length !== 11 || !/^01[3-9]\d{8}$/.test(phoneDigits)) {
          setFormError('Enter a valid phone number');
          return;
        }
      }

      // Check if email already registered before sending verification
      const cleanEmail = email.trim().toLowerCase();
      const existingEmailUser =
        registeredUsers.find((u) => u.email.toLowerCase() === cleanEmail) ||
        customers.find((c) => c.email && c.email.toLowerCase() === cleanEmail);

      if (existingEmailUser) {
        setFormError('An account with this email address already exists. Please Sign In.');
        return;
      }

      const res = await registerUser(name, email, phone, password);
      if (res.success) {
        setIsAuthModalOpen(false);
        setActiveTab('account');
      } else {
        setFormError(res.message);
      }
    } else {
      // Sign In mode
      if (!email.trim()) {
        setFormError('Please enter your email address or phone number');
        return;
      }

      if (!password) {
        setFormError('Please enter your password');
        return;
      }

      const res = await authenticateUser(email, password);
      if (res.success) {
        setIsAuthModalOpen(false);
        setActiveTab('account');
      } else {
        setFormError(res.message);
      }
    }
  };

  const handleVerifyAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerificationError(null);

    const cleanCode = verificationCode.trim();
    if (!cleanCode) {
      setVerificationError('Please enter the 6-digit verification code.');
      return;
    }

    if (cleanCode.length !== 6) {
      setVerificationError('The verification code must be exactly 6 digits.');
      return;
    }

    setIsVerifyingCode(true);
    const verRes = await verifyVerificationCode(email, cleanCode);
    if (verRes.success) {
      const regRes = await registerUser(name, email, phone, password);
      setIsVerifyingCode(false);
      if (regRes.success) {
        setIsVerifying(false);
        setVerificationCode('');
        setDebugVerificationCode(null);
        setIsAuthModalOpen(false);
        setActiveTab('account');
      } else {
        setVerificationError(regRes.message);
      }
    } else {
      setIsVerifyingCode(false);
      setVerificationError(verRes.message);
    }
  };

  const handleResendCode = async () => {
    setVerificationError(null);
    setIsSendingCode(true);
    const res = await sendVerificationCode(email, name, phone);
    setIsSendingCode(false);
    if (res.success) {
      if (res.debugCode) {
        setDebugVerificationCode(res.debugCode);
      } else {
        setDebugVerificationCode(null);
      }
    } else {
      setVerificationError(res.message);
    }
  };

  const handleSendResetLink = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError(null);

    const cleanInput = resetEmail.trim();
    if (!cleanInput) {
      setFormError('Please enter your email address or phone number');
      return;
    }

    try {
      setIsSendingReset(true);
      const res = await requestPasswordReset(cleanInput);
      if (res.success) {
        setSentTargetMasked(res.targetMasked || cleanInput);
        setForgotPasswordStep('link-sent');
        setResendCooldown(60);
      } else {
        setFormError(res.message || 'Failed to send password reset link. Please check your information.');
      }
    } catch {
      setFormError('An unexpected server error occurred. Please try again.');
    } finally {
      setIsSendingReset(false);
    }
  };

  const resetAllFields = () => {
    setIsForgotPassword(false);
    setForgotPasswordStep('email');
    setResetEmail('');
    setSentTargetMasked('');
    setFormError(null);
    setPassword('');
    setIsVerifying(false);
    setVerificationCode('');
    setDebugVerificationCode(null);
    setVerificationError(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in">
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl sm:rounded-3xl shadow-[0_0_25px_rgba(37,99,235,0.08)] border border-blue-200 max-w-md w-full p-4 sm:p-8 relative"
      >
        <button
          onClick={() => setIsAuthModalOpen(false)}
          className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-full transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* FORGOT PASSWORD FLOW */}
        {isForgotPassword ? (
          <div>
            {forgotPasswordStep === 'email' && (
              <div className="space-y-4">
                <div className="text-center space-y-2 mb-2">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500 text-white flex items-center justify-center mx-auto shadow-md">
                    <Key className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900">Forgot Password?</h2>
                  <p className="text-xs text-slate-500 px-4">
                    Enter your registered email address or phone number. We'll send you a secure link to reset your password.
                  </p>
                </div>

                <form onSubmit={handleSendResetLink} className="space-y-4">
                  {formError && (
                    <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-2.5 text-xs text-rose-800 font-semibold">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div className="flex-1 leading-relaxed">{formError}</div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Email or Phone Number *</label>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        placeholder="e.g., name@example.com or 017XXXXXXXX"
                        value={resetEmail}
                        onChange={(e) => {
                          setResetEmail(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                      />
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSendingReset}
                    className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-extrabold py-3 rounded-2xl shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2 text-xs transition-all active:scale-95 cursor-pointer"
                  >
                    {isSendingReset ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Sending Reset Link...</span>
                      </>
                    ) : (
                      <>
                        <span>Send Password Reset Link</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>

                <div className="mt-4 text-center pt-3 border-t border-slate-100 text-xs">
                  <button
                    type="button"
                    onClick={resetAllFields}
                    className="text-slate-500 font-bold hover:text-slate-800 flex items-center justify-center gap-1.5 mx-auto"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Sign In
                  </button>
                </div>
              </div>
            )}

            {forgotPasswordStep === 'link-sent' && (
              <div className="space-y-4 text-center animate-fade-in py-2">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
                  <Mail className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-xl font-extrabold text-slate-900">Check Your Email</h2>
                  <p className="text-xs text-slate-600 px-2 leading-relaxed">
                    We sent a secure password reset link to{' '}
                    <span className="font-bold text-slate-900">{sentTargetMasked || resetEmail}</span>. Click the link in the email to set a new password.
                  </p>
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || isSendingReset}
                    onClick={() => handleSendResetLink()}
                    className="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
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
                    onClick={resetAllFields}
                    className="w-full text-blue-600 font-bold hover:text-blue-700 text-xs py-2"
                  >
                    Back to Sign In
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* STANDARD SIGN IN / SIGN UP FLOW */
          <div>
            <div className="text-center space-y-2 mb-6">
              <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center mx-auto shadow-md">
                <Sparkles className="w-5 h-5" />
              </div>
              <h2 className="text-xl font-extrabold text-slate-900">
                {isSignUp ? `Create ${settings?.storeName || 'UniqDrop'} Account` : `Welcome Back to ${settings?.storeName || 'UniqDrop'}`}
              </h2>
              <p className="text-xs text-slate-500">
                {isSignUp
                  ? 'Sign up to track orders & save wishlist'
                  : 'Sign in to access your order history & profile'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-2.5 text-xs text-rose-800 font-semibold animate-shake">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="flex-1 leading-relaxed">{formError}</div>
                </div>
              )}

              {isSignUp && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      placeholder="e.g. Tanvir Hossain"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  </div>
                </div>
              )}

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    {isSignUp ? 'Email Address *' : 'Email Address or Phone Number *'}
                  </label>
                  {isSignUp && email.length > 0 && (
                    <span className={`text-[10px] font-semibold ${emailValid ? 'text-emerald-600' : 'text-rose-500'}`}>
                      {emailValid ? 'Valid Email' : 'Invalid Email Format'}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={isSignUp ? 'email' : 'text'}
                    name="email"
                    autoComplete="username"
                    required
                    placeholder={isSignUp ? 'customer@example.com' : 'e.g. name@example.com or 01712345678'}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    className={`w-full bg-slate-50 border rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 ${
                      isSignUp && email.length > 0 && !emailValid
                        ? 'border-rose-300 focus:ring-rose-500/30'
                        : 'border-slate-200 focus:ring-blue-600/30'
                    }`}
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                </div>
              </div>

              {isSignUp && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number (Optional)</label>
                  <div className="relative">
                    <input
                      type="tel"
                      placeholder="e.g. 01771031596"
                      value={phone}
                      onChange={(e) => {
                        const digitsOnly = e.target.value.replace(/\D/g, '');
                        setPhone(digitsOnly);
                        if (formError) setFormError(null);
                      }}
                      onBlur={() => setPhoneTouched(true)}
                      className={`w-full bg-slate-50 border rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 ${
                        phoneTouched && phone.length > 0 && (phone.length !== 11 || !/^01[3-9]\d{8}$/.test(phone))
                          ? 'border-rose-400 focus:ring-rose-500/30'
                          : 'border-slate-200 focus:ring-blue-600/30'
                      }`}
                    />
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  </div>
                  {phoneTouched && phone.length > 0 && (phone.length !== 11 || !/^01[3-9]\d{8}$/.test(phone)) && (
                    <p className="text-[11px] font-bold text-rose-600 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" /> Enter a valid phone number
                    </p>
                  )}
                </div>
              )}

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-bold text-slate-700">Password *</label>
                  {!isSignUp && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsForgotPassword(true);
                        setForgotPasswordStep('email');
                        setResetEmail(email); // autofill what was typed
                        setFormError(null);
                      }}
                      className="text-[11px] font-bold text-blue-600 hover:underline hover:text-blue-700 cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete={isSignUp ? 'new-password' : 'current-password'}
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-10 py-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-extrabold py-3 rounded-2xl shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2 text-xs transition-all active:scale-95 cursor-pointer"
              >
                <span>{isSignUp ? 'Create Account' : 'Sign In'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="mt-4 text-center pt-3 border-t border-slate-100 text-xs">
              <p className="text-slate-500">
                {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUp(!isSignUp);
                    setPassword('');
                    setFormError(null);
                  }}
                  className="text-blue-600 font-bold hover:underline cursor-pointer"
                >
                  {isSignUp ? 'Sign In' : 'Sign Up'}
                </button>
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

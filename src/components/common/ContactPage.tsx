import React, { useState } from 'react';
import { useShop } from '../../context/ShopContext';
import { getApiUrl } from '../../utils/api';
import { sanitizeOptionalSocialUrl } from '../../utils/socialValidation';
import {
  CONTACT_NAME_MAX_LEN,
  CONTACT_EMAIL_MAX_LEN,
  CONTACT_SUBJECT_MAX_LEN,
  CONTACT_MESSAGE_MAX_LEN,
  isValidContactEmail,
} from '../../utils/contactMessageValidation';
import {
  PhoneCall,
  Mail,
  MapPin,
  Send,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  MessageCircle,
} from 'lucide-react';

export const ContactPage: React.FC = () => {
  const { settings, showToast, setActiveTab } = useShop();

  // Form states
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Contact details with settings fallbacks
  const phone = settings?.phone || settings?.supportPhone || '+8801914575749';
  const emailAddress = settings?.email || settings?.supportEmail || 'support@uniqdrop.com';
  const location = settings?.address || settings?.supportAddress || 'Kazi Office, 27 Road, Tongi West, Gazipur - 1751, Bangladesh';
  const rawWaDigits = (settings?.whatsapp || settings?.phone || '+8801914575749').replace(/[^0-9]/g, '');
  const whatsappNumber = rawWaDigits.startsWith('880')
    ? rawWaDigits
    : rawWaDigits.startsWith('0')
    ? `88${rawWaDigits}`
    : `880${rawWaDigits}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!fullName.trim()) {
      setErrorMessage('Please enter your full name');
      return;
    }
    if (fullName.trim().length > CONTACT_NAME_MAX_LEN) {
      setErrorMessage(`Full name must be at most ${CONTACT_NAME_MAX_LEN} characters`);
      return;
    }
    if (!isValidContactEmail(email)) {
      setErrorMessage('Please enter a valid email address');
      return;
    }
    if (subject.trim().length > CONTACT_SUBJECT_MAX_LEN) {
      setErrorMessage(`Subject must be at most ${CONTACT_SUBJECT_MAX_LEN} characters`);
      return;
    }
    if (!message.trim()) {
      setErrorMessage('Please enter your message');
      return;
    }
    if (message.trim().length > CONTACT_MESSAGE_MAX_LEN) {
      setErrorMessage(`Message must be at most ${CONTACT_MESSAGE_MAX_LEN} characters`);
      return;
    }

    setIsSubmitting(true);

    try {
      // Post to contact API with fallback
      const res = await fetch(getApiUrl('/api/contact'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fullName.trim(),
          email: email.trim(),
          subject: subject.trim() || 'General Inquiry',
          message: message.trim(),
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to send message');
      }

      setSubmitSuccess(true);
      showToast('Thank you! Your message has been sent successfully.', 'success');
      setFullName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to send message. Please try again or reach out via phone.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/70 pt-6 sm:pt-8 pb-10 sm:pb-12">
      <div className="max-w-[1320px] mx-auto px-3 sm:px-4">
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1.5 text-[14px] text-slate-500 font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="text-slate-500 hover:text-blue-600 transition-colors cursor-pointer"
          >
            Home
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-900 font-semibold" aria-current="page">Contact Us</span>
        </nav>

        {/* Two-Column Responsive Layout Matching Reference */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
          {/* LEFT CARD: Get In Touch */}
          <div className="lg:col-span-5 bg-white rounded-2xl sm:rounded-3xl border border-blue-200/80 p-3.5 min-[360px]:p-4 sm:p-8 shadow-xs flex flex-col justify-between h-full">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mb-7">
                Get In Touch
              </h2>

            <div className="space-y-5">
              {/* 1. CALL US */}
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
                  <PhoneCall className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    CALL US
                  </span>
                  <a
                    href={`tel:${phone}`}
                    className="font-semibold text-slate-900 text-sm sm:text-[15px] hover:text-blue-600 transition-colors block mt-0.5 truncate"
                  >
                    {phone}
                  </a>
                  <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                    Sat – Thu, 10:00 AM – 06:00 PM
                  </p>
                </div>
              </div>

              {/* 2. EMAIL US */}
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
                  <Mail className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    EMAIL US
                  </span>
                  <a
                    href={`mailto:${emailAddress}`}
                    className="font-semibold text-slate-900 text-sm sm:text-[15px] hover:text-blue-600 transition-colors block mt-0.5 break-all"
                  >
                    {emailAddress}
                  </a>
                  <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                    We'll reply within 24 hours
                  </p>
                </div>
              </div>

              {/* 3. BUSINESS LOCATION */}
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    BUSINESS LOCATION
                  </span>
                  <p className="font-semibold text-slate-900 text-sm sm:text-[15px] mt-0.5 leading-relaxed">
                    {location}
                  </p>
                  <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                    Fast delivery available nationwide
                  </p>
                </div>
              </div>
            </div>

            </div>

            {/* Divider & Follow Us Section pinned to bottom */}
            {(() => {
              const fbHref = sanitizeOptionalSocialUrl(settings?.facebookUrl);
              const igHref = sanitizeOptionalSocialUrl(settings?.instagramUrl);
              const ytHref = sanitizeOptionalSocialUrl(settings?.youtubeUrl);
              const ttHref = sanitizeOptionalSocialUrl(settings?.tiktokUrl);
              return (
              <div className="mt-8 pt-6 border-t border-slate-100">
                <p className="text-xs sm:text-sm font-bold text-slate-800 mb-3.5">
                  Follow us for updates:
                </p>
                <div className="flex items-center gap-2.5 flex-wrap">
                  {fbHref && (
                    <a
                      href={fbHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Facebook"
                      title="Facebook"
                      className="w-9 h-9 rounded-full bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white transition-all flex items-center justify-center cursor-pointer shadow-2xs"
                    >
                      <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                      </svg>
                    </a>
                  )}

                  {igHref && (
                    <a
                      href={igHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Instagram"
                      title="Instagram"
                      className="w-9 h-9 rounded-full bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white transition-all flex items-center justify-center cursor-pointer shadow-2xs"
                    >
                      <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                      </svg>
                    </a>
                  )}

                  {ttHref && (
                    <a
                      href={ttHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="TikTok"
                      title="TikTok"
                      className="w-9 h-9 rounded-full bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white transition-all flex items-center justify-center cursor-pointer shadow-2xs"
                    >
                      <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                        <path d="M19.589 6.686a4.793 4.793 0 0 1-3.77-4.245V2h-3.445v13.672a2.896 2.896 0 0 1-2.901 2.87 2.897 2.897 0 0 1-2.892-2.87 2.896 2.896 0 0 1 2.892-2.87c.28 0 .546.046.797.126V9.457a6.294 6.294 0 0 0-.797-.052A6.337 6.337 0 0 0 3.13 15.742a6.337 6.337 0 0 0 6.342 6.342c3.503 0 6.342-2.839 6.342-6.342V8.374a8.196 8.196 0 0 0 4.887 1.589V6.518a4.832 4.832 0 0 1-1.112.168z" />
                      </svg>
                    </a>
                  )}

                  {ytHref && (
                    <a
                      href={ytHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="YouTube"
                      title="YouTube"
                      className="w-9 h-9 rounded-full bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white transition-all flex items-center justify-center cursor-pointer shadow-2xs"
                    >
                      <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                      </svg>
                    </a>
                  )}

                  {/* WhatsApp */}
                  <a
                    href={`https://wa.me/${whatsappNumber}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="WhatsApp"
                    title="WhatsApp"
                    className="w-9 h-9 rounded-full bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white transition-all flex items-center justify-center cursor-pointer shadow-2xs"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </a>
                </div>
              </div>
              );
            })()}
          </div>

          {/* RIGHT CARD: Send us a message */}
          <div className="lg:col-span-7 bg-white rounded-2xl sm:rounded-3xl border border-blue-200/80 p-3.5 min-[360px]:p-4 sm:p-8 shadow-xs flex flex-col h-full">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Send us a message
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1.5 mb-6 leading-relaxed">
              Fill out the form below and our customer service team will get back to you as soon as possible.
            </p>

            {/* Success Notification Banner */}
            {submitSuccess && (
              <div className="mb-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3 animate-fade-in text-emerald-900 text-xs sm:text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-bold text-emerald-950">Message Sent Successfully!</p>
                  <p className="text-emerald-700 text-xs mt-0.5">
                    Thank you for reaching out. We will review your message and reply within 24 hours.
                  </p>
                </div>
              </div>
            )}

            {/* Error Message */}
            {errorMessage && (
              <div className="mb-6 p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-800 font-medium animate-fade-in">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="flex-1">{errorMessage}</div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 flex-1 flex flex-col justify-between">
              <div className="space-y-4 flex-1 flex flex-col">
                {/* Row 1: Full Name & Email Address */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <input
                      type="text"
                      maxLength={CONTACT_NAME_MAX_LEN}
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Full Name"
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all"
                      required
                    />
                  </div>
                  <div>
                    <input
                      type="email"
                      maxLength={CONTACT_EMAIL_MAX_LEN}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Email Address"
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all"
                      required
                    />
                  </div>
                </div>

                {/* Row 2: Subject (Optional) */}
                <div>
                  <input
                    type="text"
                    maxLength={CONTACT_SUBJECT_MAX_LEN}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Subject (Optional)"
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all"
                  />
                </div>

                {/* Row 3: Your Message */}
                <div className="flex-1 flex flex-col">
                  <textarea
                    rows={5}
                    maxLength={CONTACT_MESSAGE_MAX_LEN}
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Your Message"
                    className="w-full flex-1 min-h-[140px] p-4 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all resize-y"
                    required
                  />
                  <div className="flex justify-end mt-1">
                    <span className="text-[11px] text-slate-400 font-medium">
                      {message.length}/{CONTACT_MESSAGE_MAX_LEN}
                    </span>
                  </div>
                </div>
              </div>

              {/* Row 4: Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 bg-blue-600 hover:bg-blue-700 disabled:opacity-70 text-white font-bold rounded-xl transition-all shadow-md shadow-blue-600/25 active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2 text-sm sm:text-base mt-auto"
              >
                <span>{isSubmitting ? 'Sending Message...' : 'Send Message'}</span>
                <Send className="w-4 h-4 ml-0.5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
export default ContactPage;

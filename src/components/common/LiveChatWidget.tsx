import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useShop } from '../../context/ShopContext';
import { motion, AnimatePresence } from 'motion/react';
import {
  MessageCircle,
  X,
} from 'lucide-react';
import {
  sanitizeLiveChatForDisplay,
  buildSafeWhatsAppUrl,
  buildSafePhoneUrl,
  buildSafeMessengerUrl,
} from '../../utils/liveChatValidation';

// 1. Official WhatsApp Brand Digital Glyph (white speech-bubble outline + handset on #25D366 green)
const WhatsAppOfficialIcon: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path
      fill="#ffffff"
      d="M16.004 3.2c-7.058 0-12.8 5.742-12.8 12.8 0 2.258.59 4.462 1.71 6.4L3.2 28.8l6.58-1.724a12.74 12.74 0 0 0 6.224 1.624h.006c7.058 0 12.8-5.742 12.8-12.8 0-3.42-1.332-6.634-3.75-9.052A12.716 12.716 0 0 0 16.004 3.2Zm0 23.338h-.004a10.6 10.6 0 0 1-5.406-1.48l-.388-.23-3.904 1.024 1.042-3.806-.252-.402a10.576 10.576 0 0 1-1.624-5.644c0-5.862 4.77-10.632 10.636-10.632 2.84 0 5.51 1.106 7.516 3.114a10.562 10.562 0 0 1 3.112 7.522c0 5.864-4.77 10.634-10.632 10.634Zm5.832-7.962c-.32-.16-1.892-.934-2.186-1.04-.292-.108-.506-.16-.72.16-.212.32-.824 1.04-1.01 1.254-.186.214-.374.24-.694.08-.32-.16-1.35-.498-2.572-1.586-.952-.85-1.594-1.898-1.78-2.218-.186-.32-.02-.494.14-.652.144-.144.32-.374.48-.56.16-.186.212-.32.32-.534.106-.214.054-.4-.026-.56-.08-.16-.72-1.734-.986-2.374-.26-.624-.524-.54-.72-.55l-.614-.01c-.214 0-.56.08-.854.4-.294.32-1.12 1.094-1.12 2.668 0 1.574 1.146 3.094 1.306 3.308.16.214 2.256 3.444 5.464 4.828.764.33 1.36.526 1.824.674.766.244 1.464.21 2.016.128.616-.092 1.892-.774 2.16-1.522.266-.746.266-1.386.186-1.52-.08-.134-.294-.214-.614-.374Z"
    />
  </svg>
);

// 2. Official Facebook Messenger Brand Icon (Crisp white speech bubble with lightning bolt cutout)
const MessengerOfficialIcon: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none">
    <path
      fill="#ffffff"
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2C6.477 2 2 6.145 2 11.258c0 2.909 1.457 5.513 3.734 7.21V22l3.418-1.876c.905.251 1.861.388 2.848.388 5.523 0 10-4.145 10-9.254C22 6.145 17.523 2 12 2zm1.042 12.445l-2.584-2.756-5.042 2.756 5.542-5.885 2.65 2.756 4.976-2.756-5.542 5.885z"
    />
  </svg>
);

// 3. Official Direct Phone Call Icon (Crisp solid white handset on vibrant emerald gradient)
const PhoneOfficialIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56a.977.977 0 0 0-1.01.24l-1.57 1.97c-2.83-1.44-5.15-3.75-6.59-6.59l1.97-1.57c.28-.28.36-.67.25-1.02A11.36 11.36 0 0 1 8.96 4.3c0-.55-.45-1-1-1H4.44C3.89 3.3 3 3.71 3 4.88 3 14.33 10.67 22 20.12 22c1.17 0 1.88-.89 1.88-1.44v-3.52c0-.55-.45-1-1-1z" />
  </svg>
);

// High-performance spring animation variants
const trayVariants = {
  closed: {
    opacity: 0,
    transition: {
      staggerChildren: 0.04,
      staggerDirection: -1,
      when: 'afterChildren',
    },
  },
  open: {
    opacity: 1,
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.02,
    },
  },
};

const itemVariants = {
  closed: {
    opacity: 0,
    scale: 0.35,
    y: 24,
    transition: {
      type: 'spring' as const,
      stiffness: 450,
      damping: 28,
    },
  },
  open: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      type: 'spring' as const,
      stiffness: 400,
      damping: 22,
      mass: 0.8,
    },
  },
};

export const LiveChatWidget: React.FC = () => {
  const { settings } = useShop();
  const hasLiveChatConfig = typeof settings?.liveChat === 'object' && settings?.liveChat !== null;
  const liveChat = useMemo(
    () => (hasLiveChatConfig ? sanitizeLiveChatForDisplay(settings?.liveChat) : undefined),
    [hasLiveChatConfig, settings?.liveChat]
  );

  // Master visibility check (do not flash before config exists)
  const isEnabled = Boolean(liveChat && liveChat.enabled !== false);
  const showGreetingEnabled = liveChat?.showGreetingPopup !== false;
  const greetingText = liveChat?.greetingMessage?.trim() || 'সাহায্য লাগবে?';

  const [isOpen, setIsOpen] = useState(false);
  const [showHelpHint, setShowHelpHint] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Position: bottom-right (default) or bottom-left
  const isLeft = liveChat?.position === 'bottom-left';

  // Active channels evaluation (Ordered so primary WhatsApp is closest to launcher button)
  const channels = useMemo(() => {
    if (!liveChat) return [];
    const list: Array<{
      id: 'whatsapp' | 'phone' | 'messenger';
      title: string;
      tooltipLabel: string;
      icon: React.ReactNode;
      bgColor: string;
      shadowColor: string;
      url: string;
      isExternal: boolean;
    }> = [];

    // 1. Facebook Messenger (Top of the speed-dial stack)
    if (liveChat.messenger.enabled) {
      const safeMsgUrl = buildSafeMessengerUrl(liveChat.messenger.pageUrlOrUsername);
      if (safeMsgUrl) {
        list.push({
          id: 'messenger',
          title: 'Facebook Messenger',
          tooltipLabel: 'Messenger',
          icon: <MessengerOfficialIcon className="w-6 h-6 sm:w-7 sm:h-7 md:w-8.5 md:h-8.5" />,
          bgColor: 'bg-gradient-to-tr from-[#0084FF] via-[#7B3FE4] to-[#FF457E] hover:brightness-110',
          shadowColor: 'shadow-indigo-500/35',
          url: safeMsgUrl,
          isExternal: true,
        });
      }
    }

    // 2. Direct Phone Call (Middle of the stack)
    if (liveChat.phoneCall.enabled) {
      const safeTelUrl = buildSafePhoneUrl(liveChat.phoneCall.phoneNumber);
      if (safeTelUrl) {
        list.push({
          id: 'phone',
          title: liveChat.phoneCall.label || 'Direct Call',
          tooltipLabel: liveChat.phoneCall.label || 'Call Now',
          icon: <PhoneOfficialIcon className="w-5 h-5 sm:w-6 sm:h-6 md:w-7.5 md:h-7.5 text-white" />,
          bgColor: 'bg-gradient-to-tr from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400',
          shadowColor: 'shadow-emerald-600/35',
          url: safeTelUrl,
          isExternal: false,
        });
      }
    }

    // 3. WhatsApp (Bottom of the stack, closest to thumb/launcher button)
    if (liveChat.whatsapp.enabled) {
      const prefillMsg =
        typeof liveChat.whatsapp.prefilledMessage === 'string'
          ? liveChat.whatsapp.prefilledMessage.trim()
          : 'Hello UniqDrop! I need some information.';
      const safeWaUrl = buildSafeWhatsAppUrl(liveChat.whatsapp.phoneNumber, prefillMsg);
      if (safeWaUrl) {
        list.push({
          id: 'whatsapp',
          title: 'WhatsApp',
          tooltipLabel: 'WhatsApp',
          icon: <WhatsAppOfficialIcon className="w-7 h-7 sm:w-8 sm:h-8 md:w-9 md:h-9" />,
          bgColor: 'bg-emerald-600 hover:bg-emerald-700',
          shadowColor: 'shadow-emerald-600/35',
          url: safeWaUrl,
          isExternal: true,
        });
      }
    }

    return list;
  }, [liveChat]);

  // Periodic greeting hint pill (respects showGreetingPopup, pauses when tray is open or tab hidden)
  useEffect(() => {
    if (!isEnabled || !showGreetingEnabled || channels.length === 0 || isOpen) {
      setShowHelpHint(false);
      return;
    }

    let hideTimeout: ReturnType<typeof setTimeout> | null = null;

    const triggerHint = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setShowHelpHint(true);
      if (hideTimeout) clearTimeout(hideTimeout);
      hideTimeout = setTimeout(() => {
        setShowHelpHint(false);
      }, 4500);
    };

    const firstShowTimer = setTimeout(triggerHint, 2800);
    const loopInterval = setInterval(triggerHint, 14000);

    return () => {
      clearTimeout(firstShowTimer);
      if (hideTimeout) clearTimeout(hideTimeout);
      clearInterval(loopInterval);
    };
  }, [isEnabled, showGreetingEnabled, channels.length, isOpen]);

  // Close speed dial on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // If disabled or no active valid channels, do not render
  if (!isEnabled || channels.length === 0) {
    return null;
  }

  const singleChannel = channels.length === 1 ? channels[0] : null;

  const handleToggleLauncher = () => {
    setIsOpen((prev) => !prev);
    setShowHelpHint(false);
  };

  return (
    <div
      ref={containerRef}
      className={`fixed z-40 transition-all duration-300 pointer-events-auto select-none ${isLeft
          ? 'left-4 sm:left-7 bottom-[98px] lg:bottom-9'
          : 'right-4 sm:right-7 bottom-[98px] lg:bottom-9'
        }`}
    >
      {/* 1. PERIODIC GREETING HINT PILL (Respects showGreetingPopup & custom greetingMessage) */}
      <AnimatePresence>
        {showGreetingEnabled && showHelpHint && !isOpen && (
          singleChannel ? (
            <motion.a
              href={singleChannel.url}
              target={singleChannel.isExternal ? '_blank' : undefined}
              rel={singleChannel.isExternal ? 'noopener noreferrer' : undefined}
              onClick={() => setShowHelpHint(false)}
              initial={{ opacity: 0, y: 8, scale: 0.88 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.9 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className={`absolute -top-11 md:-top-13 ${isLeft ? '-left-1' : '-right-2'
                } pointer-events-auto cursor-pointer`}
            >
              <div className="relative px-3.5 py-1.5 md:px-4.5 md:py-2 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs md:text-sm font-bold md:font-semibold shadow-lg shadow-emerald-500/25 border border-white/25 whitespace-nowrap flex items-center gap-2 md:gap-2.5 tracking-wide">
                <span className="w-1.5 h-1.5 md:w-2 md:h-2 rounded-full bg-white animate-pulse motion-reduce:animate-none shrink-0"></span>
                <span>{greetingText}</span>
                <div
                  className={`absolute -bottom-1 md:-bottom-1.5 ${isLeft ? 'left-6 md:left-7 bg-emerald-500' : 'right-5 md:right-7 bg-teal-600'
                    } w-2 h-2 md:w-2.5 md:h-2.5 rotate-45 border-r border-b border-white/20 pointer-events-none`}
                ></div>
              </div>
            </motion.a>
          ) : (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 8, scale: 0.88 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.9 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              onClick={handleToggleLauncher}
              className={`absolute -top-11 md:-top-13 ${isLeft ? '-left-1' : '-right-2'
                } pointer-events-auto cursor-pointer`}
            >
              <div className="relative px-3.5 py-1.5 md:px-4.5 md:py-2 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs md:text-sm font-bold md:font-semibold shadow-lg shadow-emerald-500/25 border border-white/25 whitespace-nowrap flex items-center gap-2 md:gap-2.5 tracking-wide">
                <span className="w-1.5 h-1.5 md:w-2 md:h-2 rounded-full bg-white animate-pulse motion-reduce:animate-none shrink-0"></span>
                <span>{greetingText}</span>
                <div
                  className={`absolute -bottom-1 md:-bottom-1.5 ${isLeft ? 'left-6 md:left-7 bg-emerald-500' : 'right-5 md:right-7 bg-teal-600'
                    } w-2 h-2 md:w-2.5 md:h-2.5 rotate-45 border-r border-b border-white/20 pointer-events-none`}
                ></div>
              </div>
            </motion.button>
          )
        )}
      </AnimatePresence>

      {/* 2. ULTRA-SMOOTH FLOATING SPEED-DIAL CHAT ICONS (Native <a> links to prevent mobile popup blockers) */}
      <AnimatePresence>
        {isOpen && !singleChannel && (
          <motion.div
            id="uniqdrop-live-chat-tray"
            role="menu"
            variants={trayVariants}
            initial="closed"
            animate="open"
            exit="closed"
            className="absolute bottom-16 sm:bottom-18 md:bottom-20 left-0 right-0 flex flex-col items-center gap-3 md:gap-3.5 pb-1 pointer-events-auto"
          >
            {channels.map((ch) => (
              <motion.div
                key={ch.id}
                variants={itemVariants}
                className="relative group flex items-center justify-center"
              >
                {/* Desktop-only hover tooltip */}
                <div
                  className={`hidden md:flex items-center absolute ${isLeft ? 'left-full ml-3.5' : 'right-full mr-3.5'
                    } top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 pointer-events-none transition-all duration-200 ease-out ${isLeft
                      ? '-translate-x-1.5 group-hover:translate-x-0'
                      : 'translate-x-1.5 group-hover:translate-x-0'
                    } z-50`}
                >
                  <div className="relative px-3.5 py-2 rounded-xl bg-slate-900/95 backdrop-blur-md text-white text-sm font-bold shadow-xl border border-white/15 whitespace-nowrap tracking-wide flex items-center">
                    <span>{ch.tooltipLabel}</span>
                    <div
                      className={`absolute top-1/2 -translate-y-1/2 ${isLeft
                          ? '-left-1 border-b border-l border-white/15'
                          : '-right-1 border-t border-r border-white/15'
                        } w-2.5 h-2.5 rotate-45 bg-slate-900/95`}
                    />
                  </div>
                </div>

                <motion.a
                  role="menuitem"
                  href={ch.url}
                  target={ch.isExternal ? '_blank' : undefined}
                  rel={ch.isExternal ? 'noopener noreferrer' : undefined}
                  whileHover={{
                    scale: 1.15,
                    transition: { type: 'spring', stiffness: 500, damping: 20 },
                  }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => {
                    setIsOpen(false);
                    setShowHelpHint(false);
                  }}
                  className={`w-12 h-12 sm:w-13 sm:h-13 md:w-16 md:h-16 rounded-full ${ch.bgColor} flex items-center justify-center shadow-lg ${ch.shadowColor} transition-colors cursor-pointer border-2 border-white select-none`}
                  aria-label={ch.title}
                >
                  {ch.icon}
                </motion.a>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3. MAIN FLOATING LAUNCHER CIRCULAR BUTTON (Native <a> when single channel, accessible toggle button otherwise) */}
      {singleChannel ? (
        <motion.a
          href={singleChannel.url}
          target={singleChannel.isExternal ? '_blank' : undefined}
          rel={singleChannel.isExternal ? 'noopener noreferrer' : undefined}
          whileTap={{ scale: 0.92 }}
          onClick={() => setShowHelpHint(false)}
          className={`relative w-13 h-13 sm:w-14 sm:h-14 md:w-16 md:h-16 rounded-full flex items-center justify-center shadow-lg hover:shadow-xl transition-all duration-300 cursor-pointer ${singleChannel.bgColor} text-white border-2 border-white shadow-emerald-500/30`}
          title={`Open ${singleChannel.title}`}
          aria-label={`Open ${singleChannel.title}`}
        >
          <span className="absolute -inset-1 rounded-full bg-emerald-400/30 animate-ping motion-reduce:animate-none opacity-60 pointer-events-none"></span>
          <span className="flex items-center justify-center">{singleChannel.icon}</span>
        </motion.a>
      ) : (
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={handleToggleLauncher}
          aria-expanded={isOpen}
          aria-controls="uniqdrop-live-chat-tray"
          className={`relative w-13 h-13 sm:w-14 sm:h-14 md:w-16 md:h-16 rounded-full flex items-center justify-center shadow-lg hover:shadow-xl transition-all duration-300 cursor-pointer ${isOpen
              ? 'bg-slate-900 text-white shadow-slate-900/35 border-2 border-slate-800'
              : 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:brightness-105 shadow-emerald-500/30 border-2 border-white'
            }`}
          title={isOpen ? 'চ্যাট বন্ধ করুন' : 'লাইভ চ্যাট সহায়তা'}
          aria-label={isOpen ? 'Close Live Chat Support' : 'Open Live Chat Support'}
        >
          {!isOpen && (
            <span className="absolute -inset-1 rounded-full bg-emerald-400/30 animate-ping motion-reduce:animate-none opacity-60 pointer-events-none"></span>
          )}

          <motion.div
            animate={{
              rotate: isOpen ? 180 : 0,
              scale: isOpen ? 1.05 : 1,
            }}
            transition={{
              type: 'spring',
              stiffness: 350,
              damping: 24,
            }}
            className="flex items-center justify-center"
          >
            {isOpen ? (
              <X className="w-5.5 h-5.5 md:w-6.5 md:h-6.5 text-white stroke-[2.2]" />
            ) : (
              <div className="relative">
                <MessageCircle className="w-6 h-6 md:w-7 md:h-7 text-white stroke-[2]" />
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 md:w-3 md:h-3 rounded-full bg-white ring-2 ring-emerald-500 flex items-center justify-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                </span>
              </div>
            )}
          </motion.div>
        </motion.button>
      )}
    </div>
  );
};

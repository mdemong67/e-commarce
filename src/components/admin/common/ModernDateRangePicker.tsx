import React, { useState, useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CalendarRange,
  X,
  RotateCcw,
  Check,
  ChevronDown,
  ArrowRight,
} from 'lucide-react';

export interface ModernDateRangePickerProps {
  startDate?: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD
  onApply: (start: string, end: string) => void;
  onClose: () => void;
  isOpen: boolean;
  onSelectAllTime?: () => void;
  onResetToDefault?: () => void;
  isAllTime?: boolean;
}

const MONTHS = [
  { value: '01', label: 'Jan' },
  { value: '02', label: 'Feb' },
  { value: '03', label: 'Mar' },
  { value: '04', label: 'Apr' },
  { value: '05', label: 'May' },
  { value: '06', label: 'Jun' },
  { value: '07', label: 'Jul' },
  { value: '08', label: 'Aug' },
  { value: '09', label: 'Sep' },
  { value: '10', label: 'Oct' },
  { value: '11', label: 'Nov' },
  { value: '12', label: 'Dec' },
];

const toYMD = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const getDaysInMonth = (year: number, monthStr: string): number => {
  const m = parseInt(monthStr, 10);
  return new Date(year, m, 0).getDate();
};

const formatBadgeDate = (dateStr: string): string => {
  if (!dateStr) return 'Not set';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || isNaN(parts[0]) || isNaN(parts[1]) || isNaN(parts[2])) {
    return 'Not set';
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const ModernDateRangePicker: React.FC<ModernDateRangePickerProps> = ({
  startDate,
  endDate,
  onApply,
  onClose,
  isOpen,
  onSelectAllTime,
  onResetToDefault,
  isAllTime = false,
}) => {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [desktopAlign, setDesktopAlign] = useState<'right' | 'left'>('right');

  // Detect whether desktop popover has room to align left or right
  useEffect(() => {
    if (!isOpen) return;
    const calculateAlignment = () => {
      if (containerRef.current) {
        const parent = containerRef.current.parentElement;
        if (parent) {
          const rect = parent.getBoundingClientRect();
          // If button's right edge is closer than 480px from left viewport edge,
          // aligning right would push a 460px popover off-screen to the left.
          if (rect.right < 480 && rect.left + 460 <= window.innerWidth) {
            setDesktopAlign('left');
          } else {
            setDesktopAlign('right');
          }
        }
      }
    };
    calculateAlignment();
    window.addEventListener('resize', calculateAlignment);
    return () => window.removeEventListener('resize', calculateAlignment);
  }, [isOpen]);

  // Close when pressing the Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Lock background scrolling on mobile when modal is open
  useEffect(() => {
    if (!isOpen) return;
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [isOpen]);

  const currentYear = new Date().getFullYear();
  const availableYears = useMemo(() => {
    const list: number[] = [];
    for (let y = currentYear - 3; y <= currentYear + 2; y++) {
      list.push(y);
    }
    return list;
  }, [currentYear]);

  // Internal date strings (YYYY-MM-DD)
  const [start, setStart] = useState<string>(() => {
    if (startDate) return startDate;
    const d = new Date(Date.now() - 29 * 86400000);
    return toYMD(d);
  });

  const [end, setEnd] = useState<string>(() => {
    if (endDate) return endDate;
    return toYMD(new Date());
  });

  // Sync when reopened or props change
  useEffect(() => {
    if (isOpen) {
      if (startDate) setStart(startDate);
      if (endDate) setEnd(endDate);
    }
  }, [isOpen, startDate, endDate]);

  // Breakdown of start parts
  const [startYear, startMonth, startDay] = useMemo(() => {
    if (start && start.includes('-')) {
      const p = start.split('-');
      return [p[0], p[1], p[2]];
    }
    const now = new Date();
    return [String(now.getFullYear()), '01', '01'];
  }, [start]);

  // Breakdown of end parts
  const [endYear, endMonth, endDay] = useMemo(() => {
    if (end && end.includes('-')) {
      const p = end.split('-');
      return [p[0], p[1], p[2]];
    }
    const now = new Date();
    return [String(now.getFullYear()), '12', '31'];
  }, [end]);

  // Days list for start & end based on selected month/year
  const startDaysCount = useMemo(() => {
    return getDaysInMonth(parseInt(startYear, 10) || currentYear, startMonth);
  }, [startYear, startMonth, currentYear]);

  const endDaysCount = useMemo(() => {
    return getDaysInMonth(parseInt(endYear, 10) || currentYear, endMonth);
  }, [endYear, endMonth, currentYear]);

  const handleStartChange = (y: string, m: string, d: string) => {
    const maxDays = getDaysInMonth(parseInt(y, 10), m);
    let validDay = parseInt(d, 10);
    if (validDay > maxDays) validDay = maxDays;
    const finalDay = String(validDay).padStart(2, '0');
    setStart(`${y}-${m}-${finalDay}`);
  };

  const handleEndChange = (y: string, m: string, d: string) => {
    const maxDays = getDaysInMonth(parseInt(y, 10), m);
    let validDay = parseInt(d, 10);
    if (validDay > maxDays) validDay = maxDays;
    const finalDay = String(validDay).padStart(2, '0');
    setEnd(`${y}-${m}-${finalDay}`);
  };

  const handlePreset = (type: 'today' | 'yesterday' | '7d' | '30d' | 'this_month' | 'last_month' | 'this_year') => {
    const now = new Date();
    let s = new Date();
    let e = new Date();

    switch (type) {
      case 'today':
        s = now;
        e = now;
        break;
      case 'yesterday': {
        const y = new Date(now.getTime() - 86400000);
        s = y;
        e = y;
        break;
      }
      case '7d':
        s = new Date(now.getTime() - 6 * 86400000);
        e = now;
        break;
      case '30d':
        s = new Date(now.getTime() - 29 * 86400000);
        e = now;
        break;
      case 'this_month':
        s = new Date(now.getFullYear(), now.getMonth(), 1);
        e = now;
        break;
      case 'last_month':
        s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        e = new Date(now.getFullYear(), now.getMonth(), 0);
        break;
      case 'this_year':
        s = new Date(now.getFullYear(), 0, 1);
        e = now;
        break;
    }

    setStart(toYMD(s));
    setEnd(toYMD(e));
  };

  const handleReset = () => {
    const now = new Date();
    setStart(toYMD(new Date(now.getTime() - 29 * 86400000)));
    setEnd(toYMD(now));
    if (onResetToDefault) {
      onResetToDefault();
      onClose();
    }
  };

  const handleSave = () => {
    let finalStart = start;
    let finalEnd = end;
    if (finalStart && finalEnd && finalStart > finalEnd) {
      // Auto swap if inverted
      const temp = finalStart;
      finalStart = finalEnd;
      finalEnd = temp;
    }
    onApply(finalStart, finalEnd);
    onClose();
  };

  const daysDifference = useMemo(() => {
    if (!start || !end) return 0;
    const s = new Date(start);
    const e = new Date(end);
    const diffTime = Math.abs(e.getTime() - s.getTime());
    return Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
  }, [start, end]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Mobile Dimmed Backdrop Overlay (visible on < md) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs md:hidden"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-hidden="true"
          />

          {/* Positioning Shell: Fixed Centered Dialog on Mobile, Smart-Aligned Popover on Desktop */}
          <div
            ref={containerRef}
            className={`fixed inset-0 z-50 flex items-center justify-center p-3 pointer-events-none md:inset-auto md:top-full md:mt-2 md:block md:p-0 md:w-[460px] md:absolute ${
              desktopAlign === 'left' ? 'md:left-0 md:right-auto' : 'md:right-0 md:left-auto'
            }`}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -6 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }}
              onClick={(e) => e.stopPropagation()}
              style={{ transformOrigin: desktopAlign === 'left' ? 'top left' : 'top right' }}
              className="pointer-events-auto w-full max-w-[420px] max-h-[92vh] overflow-y-auto bg-white rounded-2xl border border-slate-200/90 shadow-2xl p-4 sm:p-5 space-y-3.5 sm:space-y-4 md:max-h-none md:max-w-none md:overflow-visible md:w-full"
            >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
              <CalendarRange className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 tracking-tight leading-none">
                Select Custom Date Range
              </h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                Quickly select Month, Year & Date or pick a preset
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Presets Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none sm:flex-wrap pt-0.5">
          {[
            { id: 'today', label: 'Today' },
            { id: 'yesterday', label: 'Yesterday' },
            { id: '7d', label: 'Last 7 Days' },
            { id: '30d', label: 'Last 30 Days' },
            { id: 'this_month', label: 'This Month' },
            { id: 'last_month', label: 'Last Month' },
            { id: 'this_year', label: 'This Year' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handlePreset(p.id as any)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-600 text-[11px] font-medium text-slate-600 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {p.label}
            </button>
          ))}
          {onSelectAllTime && (
            <button
              type="button"
              onClick={() => {
                onSelectAllTime();
                onClose();
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isAllTime
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 hover:bg-blue-50 hover:text-blue-600 text-slate-600'
              }`}
            >
              All Time
            </button>
          )}
        </div>

        {/* 2-Column Inputs: Start Date & End Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {/* Start Date Card */}
          <div className="bg-slate-50/80 p-3 rounded-2xl border border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-600" /> Start Date
              </span>
              <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-100">
                {formatBadgeDate(start)}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {/* Day */}
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase tracking-wider">
                  Day
                </label>
                <div className="relative">
                  <select
                    value={startDay}
                    onChange={(e) => handleStartChange(startYear, startMonth, e.target.value)}
                    className="w-full text-xs font-bold bg-white border border-slate-200 rounded-xl px-2 pr-5 py-2 text-slate-800 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 cursor-pointer appearance-none"
                  >
                    {Array.from({ length: startDaysCount }, (_, i) => {
                      const d = String(i + 1).padStart(2, '0');
                      return (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-3 pointer-events-none" />
                </div>
              </div>

              {/* Month */}
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase tracking-wider">
                  Month
                </label>
                <div className="relative">
                  <select
                    value={startMonth}
                    onChange={(e) => handleStartChange(startYear, e.target.value, startDay)}
                    className="w-full text-xs font-bold bg-white border border-slate-200 rounded-xl px-2 pr-5 py-2 text-slate-800 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 cursor-pointer appearance-none"
                  >
                    {MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-3 pointer-events-none" />
                </div>
              </div>

              {/* Year */}
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase tracking-wider">
                  Year
                </label>
                <div className="relative">
                  <select
                    value={startYear}
                    onChange={(e) => handleStartChange(e.target.value, startMonth, startDay)}
                    className="w-full text-xs font-bold bg-white border border-slate-200 rounded-xl px-1.5 pr-5 py-2 text-slate-800 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 cursor-pointer appearance-none"
                  >
                    {availableYears.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-3 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>

          {/* End Date Card */}
          <div className="bg-slate-50/80 p-3 rounded-2xl border border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-600" /> End Date
              </span>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-100">
                {formatBadgeDate(end)}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {/* Day */}
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase tracking-wider">
                  Day
                </label>
                <div className="relative">
                  <select
                    value={endDay}
                    onChange={(e) => handleEndChange(endYear, endMonth, e.target.value)}
                    className="w-full text-xs font-bold bg-white border border-slate-200 rounded-xl px-2 pr-5 py-2 text-slate-800 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 cursor-pointer appearance-none"
                  >
                    {Array.from({ length: endDaysCount }, (_, i) => {
                      const d = String(i + 1).padStart(2, '0');
                      return (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-3 pointer-events-none" />
                </div>
              </div>

              {/* Month */}
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase tracking-wider">
                  Month
                </label>
                <div className="relative">
                  <select
                    value={endMonth}
                    onChange={(e) => handleEndChange(endYear, e.target.value, endDay)}
                    className="w-full text-xs font-bold bg-white border border-slate-200 rounded-xl px-2 pr-5 py-2 text-slate-800 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 cursor-pointer appearance-none"
                  >
                    {MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-3 pointer-events-none" />
                </div>
              </div>

              {/* Year */}
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase tracking-wider">
                  Year
                </label>
                <div className="relative">
                  <select
                    value={endYear}
                    onChange={(e) => handleEndChange(e.target.value, endMonth, endDay)}
                    className="w-full text-xs font-bold bg-white border border-slate-200 rounded-xl px-1.5 pr-5 py-2 text-slate-800 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 cursor-pointer appearance-none"
                  >
                    {availableYears.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-3 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Selected Range Summary Bar */}
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs font-semibold text-slate-700">
          <div className="flex items-center gap-1.5 truncate">
            <span>Range:</span>
            <span className="font-bold text-slate-900">{formatBadgeDate(start)}</span>
            <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
            <span className="font-bold text-slate-900">{formatBadgeDate(end)}</span>
          </div>
          {daysDifference > 0 && (
            <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-100 shrink-0">
              {daysDifference} {daysDifference === 1 ? 'Day' : 'Days'}
            </span>
          )}
        </div>

        {/* Footer Buttons */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl transition-all cursor-pointer active:scale-95"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply Filter</span>
            </button>
          </div>
        </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
};

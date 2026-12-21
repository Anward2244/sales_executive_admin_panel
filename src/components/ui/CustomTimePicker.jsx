import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { FiClock } from 'react-icons/fi';

const CustomTimePicker = ({ value, onChange, label, align = 'right', className = '' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const popupRef = useRef(null);

  const [coords, setCoords] = useState({
    top: 0,
    left: 0,
    openUp: false
  });

  const updatePosition = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    const popupWidth = 240; // w-60 = 15rem = 240px
    const popupHeight = popupRef.current ? popupRef.current.offsetHeight : 210;

    let left;
    if (align === 'right') {
      left = rect.right - popupWidth;
    } else {
      left = rect.left;
    }

    if (left + popupWidth > viewportWidth - 12) {
      left = Math.max(12, viewportWidth - popupWidth - 12);
    }
    if (left < 12) {
      left = 12;
    }

    const spaceBelow = viewportHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUp = spaceBelow < popupHeight && spaceAbove > spaceBelow;
    const top = openUp ? rect.top - popupHeight - 6 : rect.bottom + 6;

    setCoords({
      top: Math.max(8, top),
      left,
      openUp
    });
  }, [align]);

  useEffect(() => {
    if (!isOpen) return;

    updatePosition();

    const handleClickOutside = (event) => {
      if (
        containerRef.current && !containerRef.current.contains(event.target) &&
        popupRef.current && !popupRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleScrollOrResize = () => {
      updatePosition();
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (isOpen) {
      updatePosition();
    }
  }, [isOpen, updatePosition]);

  const toggleOpen = () => {
    if (!isOpen) {
      updatePosition();
    }
    setIsOpen((prev) => !prev);
  };

  // Parse HH:MM (24h) to 12h structure
  const parseTime = (timeVal) => {
    if (!timeVal) {
      return { hour12: 12, minute: 0, period: 'AM' };
    }
    const parts = timeVal.split(':');
    if (parts.length < 2) {
      return { hour12: 12, minute: 0, period: 'AM' };
    }
    const h24 = parseInt(parts[0], 10);
    const min = parseInt(parts[1], 10);

    const period = h24 >= 12 ? 'PM' : 'AM';
    const hour12 = h24 % 12 || 12;

    return { hour12, minute: min, period };
  };

  // Convert 12h structure to HH:MM (24h)
  const formatTime24 = (h12, min, prd) => {
    let h24 = h12 % 12;
    if (prd === 'PM') {
      h24 += 12;
    }
    const hh = String(h24).padStart(2, '0');
    const mm = String(min).padStart(2, '0');
    return `${hh}:${mm}`;
  };

  const { hour12, minute, period } = parseTime(value);

  const handleSelectHour = (h) => {
    const time24 = formatTime24(h, minute, period);
    onChange(time24);
  };

  const handleSelectMinute = (m) => {
    const time24 = formatTime24(hour12, m, period);
    onChange(time24);
  };

  const handleSelectPeriod = (p) => {
    const time24 = formatTime24(hour12, minute, p);
    onChange(time24);
  };

  const getDisplayValue = () => {
    if (!value) return '--:-- --';
    const formattedMin = String(minute).padStart(2, '0');
    return `${String(hour12).padStart(2, '0')}:${formattedMin} ${period}`;
  };

  // Lists
  const hours = Array.from({ length: 12 }, (_, i) => i + 1);
  const minutes = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

  return (
    <div ref={containerRef} className={`relative select-none ${className}`}>
      {/* Trigger Button */}
      <div
        onClick={toggleOpen}
        className="flex items-center justify-between gap-2 bg-white/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 hover:border-blue-500/40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer rounded-xl px-3 py-2 w-full h-[38px] shadow-md"
      >
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase select-none">{label}:</span>
          <span className="text-xs text-slate-900 dark:text-white font-bold font-mono min-w-[76px] text-left">
            {getDisplayValue()}
          </span>
        </div>
        <FiClock className="text-blue-500 dark:text-blue-400 hover:text-blue-400 transition-colors text-xs pointer-events-none" />
      </div>

      {/* Dropdown Popup rendered into document.body via createPortal to escape parent overflow-hidden & stacking contexts */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={popupRef}
          style={{
            position: 'fixed',
            top: `${coords.top}px`,
            left: `${coords.left}px`
          }}
          className="bg-white/40 dark:bg-slate-900/25 backdrop-blur-md border border-slate-200/90 dark:border-white/15 rounded-2xl p-3 shadow-2xl dark:shadow-black/80 w-60 z-[99999] animate-in fade-in zoom-in-95 duration-150 flex gap-3"
        >
          {/* Hours column */}
          <div className="flex flex-col flex-1">
            <span className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase text-center mb-1.5 select-none">Hour</span>
            <div className="flex flex-col gap-0.5 overflow-y-auto max-h-36 pr-1 no-scrollbar">
              {hours.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => handleSelectHour(h)}
                  className={`py-1 text-xs font-bold rounded-lg transition-all text-center cursor-pointer ${
                    hour12 === h
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/35'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {String(h).padStart(2, '0')}
                </button>
              ))}
            </div>
          </div>

          {/* Minutes column */}
          <div className="flex flex-col flex-1">
            <span className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase text-center mb-1.5 select-none">Min</span>
            <div className="flex flex-col gap-0.5 overflow-y-auto max-h-36 pr-1 no-scrollbar">
              {minutes.map((m) => {
                const minVal = parseInt(m, 10);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleSelectMinute(minVal)}
                    className={`py-1 text-xs font-bold rounded-lg transition-all text-center cursor-pointer ${
                      minute === minVal
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-600/35'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          {/* AM/PM Period column */}
          <div className="flex flex-col justify-center gap-1.5 w-12 border-l border-slate-200/80 dark:border-white/10 pl-3">
            <button
              type="button"
              onClick={() => handleSelectPeriod('AM')}
              className={`py-2 text-xs font-black rounded-lg transition-all text-center cursor-pointer ${
                period === 'AM'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/35'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              AM
            </button>
            <button
              type="button"
              onClick={() => handleSelectPeriod('PM')}
              className={`py-2 text-xs font-black rounded-lg transition-all text-center cursor-pointer ${
                period === 'PM'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/35'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              PM
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default CustomTimePicker;

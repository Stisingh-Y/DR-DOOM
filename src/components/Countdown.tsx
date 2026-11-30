import { useEffect, useMemo, useState } from 'react';

const DEFAULT_TARGET = '2026-12-18T00:00:00+05:30';

interface CountdownProps {
  targetDate?: string;
}

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function getTimeLeft(targetMs: number): TimeLeft | null {
  const diff = targetMs - Date.now();
  if (diff <= 0) return null;

  const totalSeconds = Math.floor(diff / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

function CrackedHourglass() {
  return (
    <svg
      viewBox="0 0 64 76"
      className="h-12 w-12 sm:h-14 sm:w-14"
      aria-hidden="true"
      style={{ filter: 'drop-shadow(0 0 10px rgba(57,229,140,0.55))' }}
    >
      <g
        fill="none"
        stroke="#39E58C"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M14 8h36M14 68h36" />
        <path d="M18 8c0 13 11 17 11 26s-11 13-11 26c0 5 4 8 14 8s14-3 14-8c0-13-11-17-11-26s11-13 11-26" />
        <path d="M26 38l6 5-3 7 7-4 4 6" strokeWidth="2" opacity="0.92" />
        <path d="M38 20l-3 8 4 4-2 6" strokeWidth="1.8" opacity="0.8" />
        <path d="M21 62c4-4 9-6 11-6s7 2 11 6" strokeWidth="1.6" opacity="0.7" />
        <path d="M31 30h2M30 47h2M33 52h2" strokeWidth="2" opacity="0.65" />
      </g>
    </svg>
  );
}

function FlipNumber({ value }: { value: number }) {
  const text = String(value).padStart(2, '0');
  return (
    <span key={text} className="flip-digit">
      {text}
    </span>
  );
}

export function Countdown({ targetDate = DEFAULT_TARGET }: CountdownProps) {
  const targetMs = useMemo(() => new Date(targetDate).getTime(), [targetDate]);
  const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(() => getTimeLeft(targetMs));

  useEffect(() => {
    setTimeLeft(getTimeLeft(targetMs));

    const intervalId = window.setInterval(() => {
      setTimeLeft(getTimeLeft(targetMs));
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [targetMs]);

  const units = timeLeft
    ? [
        { label: 'Days', value: timeLeft.days },
        { label: 'Hours', value: timeLeft.hours },
        { label: 'Minutes', value: timeLeft.minutes },
        { label: 'Seconds', value: timeLeft.seconds },
      ]
    : [];

  return (
    <div data-float className="w-full max-w-md">
      <div className="relative border border-primary bg-surface px-4 py-4 sm:px-5 sm:py-5 shadow-[0_0_32px_rgba(57,229,140,0.16)]">
        <div className="flex justify-center">
          <CrackedHourglass />
        </div>

        {timeLeft ? (
          <>
            <p className="mt-1 text-center font-display text-[10px] sm:text-xs tracking-[0.24em] text-ink/80">
              THE LAST DAY ARRIVES IN
            </p>
            <div className="mt-3 grid grid-cols-4 gap-1.5 sm:gap-3" role="timer" aria-label="Countdown to launch">
              {units.map((unit) => (
                <div
                  key={unit.label}
                  className="min-w-0 bg-bg border border-primary/50 px-1 py-2.5 text-center shadow-[inset_0_1px_0_rgba(57,229,140,0.10)] sm:px-2.5 sm:py-3"
                >
                  <div className="flip-stage font-display text-xl sm:text-3xl leading-none text-accent tabular-nums [text-shadow:0_0_12px_rgba(57,229,140,0.35)]">
                    <FlipNumber value={unit.value} />
                  </div>
                  <div className="mt-1.5 font-display text-[8px] uppercase tracking-[0.12em] text-ink/60 sm:text-[10px]">
                    {unit.label}
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="mt-4 font-display text-center text-sm tracking-[0.2em] text-accent sm:text-base">
            THE DAY HAS ARRIVED
          </p>
        )}
      </div>
    </div>
  );
}

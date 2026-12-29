import React, { useEffect, useRef, useState } from 'react';

interface ToggleSwitchProps {
  label: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  compact?: boolean;
}

/**
 * Accessible horizontal toggle-switch row using compositor-only squash-and-stretch thumb animation.
 */
export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  label,
  checked,
  onChange,
  disabled = false,
  compact = false,
}) => {
  const prevCheckedRef = useRef<boolean>(checked);
  const [animClass, setAnimClass] = useState<string>('');

  useEffect(() => {
    if (prevCheckedRef.current === checked) return;
    prevCheckedRef.current = checked;
    setAnimClass(checked ? 'animate-toggle-on' : 'animate-toggle-off');
  }, [checked]);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
      className={`w-full flex items-center justify-between gap-3 rounded-lg text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6F4E]/50 dark:focus-visible:ring-emerald-400/50 ${
        compact ? 'min-h-[34px] py-1 px-1' : 'min-h-[40px] py-1.5 px-1'
      } hover:bg-[#F6F7F5] dark:hover:bg-[#1C2128]/70`}
    >
      <span
        className={`${
          compact ? 'text-xs' : 'text-[13px]'
        } font-medium text-[#1F2937] dark:text-[#E6EDF3] select-none`}
      >
        {label}
      </span>

      <span
        aria-hidden="true"
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-180 ease-out ${
          checked
            ? 'bg-[#2F6F4E] dark:bg-emerald-500'
            : 'bg-[#D0D5DD] dark:bg-[#30363D]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs origin-center ${
            animClass
              ? animClass
              : checked
                ? 'translate-x-[18px]'
                : 'translate-x-[2px]'
          }`}
        />
      </span>
    </button>
  );
};

'use client';

import { useState, useEffect } from 'react';
import { ClockIcon } from './ui/icons';
import { SelectMenu } from './ui/SelectMenu';

interface ExpirySelectorProps {
  onChange: (minutes: number) => void;
}

const OPTION_MINUTES: Record<string, number> = {
  never: 0,
  '1m': 1,
  '1h': 60,
  '24h': 24 * 60,
  '7d': 7 * 24 * 60,
  '30d': 30 * 24 * 60,
};

const EXPIRY_OPTIONS = [
  { value: 'never', label: '永不过期' },
  { value: '1m', label: '1 分钟' },
  { value: '1h', label: '1 小时' },
  { value: '24h', label: '1 天' },
  { value: '7d', label: '7 天' },
  { value: '30d', label: '30 天' },
  { value: 'custom', label: '自定义' },
];

const UNIT_OPTIONS = [
  { value: 'minutes', label: '分钟' },
  { value: 'hours', label: '小时' },
];

export default function ExpirySelector({ onChange }: ExpirySelectorProps) {
  const [selectedOption, setSelectedOption] = useState<string>('never');
  const [customValue, setCustomValue] = useState<string>('1');
  const [timeUnit, setTimeUnit] = useState<'minutes' | 'hours'>('hours');

  useEffect(() => {
    onChange(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emitCustomMinutes = (raw: string, unit: 'minutes' | 'hours') => {
    const parsed = parseInt(raw, 10);
    const valid = !Number.isNaN(parsed) && parsed > 0 ? parsed : 1;
    onChange(unit === 'minutes' ? valid : valid * 60);
  };

  const handleOptionChange = (option: string) => {
    setSelectedOption(option);
    if (option === 'custom') {
      emitCustomMinutes(customValue, timeUnit);
      return;
    }
    onChange(OPTION_MINUTES[option] ?? 0);
  };

  const handleCustomValueChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setCustomValue(raw);
    if (selectedOption === 'custom') {
      emitCustomMinutes(raw, timeUnit);
    }
  };

  const handleCustomValueBlur = () => {
    const parsed = parseInt(customValue, 10);
    if (Number.isNaN(parsed) || parsed <= 0) {
      setCustomValue('1');
      if (selectedOption === 'custom') {
        emitCustomMinutes('1', timeUnit);
      }
    }
  };

  const handleTimeUnitChange = (unitValue: string) => {
    const unit = unitValue === 'minutes' ? 'minutes' : 'hours';
    setTimeUnit(unit);
    if (selectedOption === 'custom') {
      emitCustomMinutes(customValue, unit);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center text-xs font-medium text-[color:var(--fg-muted)]">
        <ClockIcon className="h-3.5 w-3.5 mr-1.5 text-indigo-400" />
        <span>过期时间</span>
      </div>

      <div className="flex items-center gap-2 min-w-0">
        <SelectMenu
          value={selectedOption}
          options={EXPIRY_OPTIONS}
          ariaLabel="过期时间"
          onChange={handleOptionChange}
          className="flex-1 min-w-0"
        />

        {selectedOption === 'custom' && (
          <>
            <input
              type="number"
              min="1"
              step="1"
              value={customValue}
              onChange={handleCustomValueChange}
              onBlur={handleCustomValueBlur}
              className="if-input w-16 h-10 px-2 text-center text-sm shrink-0"
              aria-label="自定义时间值"
            />
            <SelectMenu
              value={timeUnit}
              options={UNIT_OPTIONS}
              ariaLabel="自定义时间单位"
              onChange={handleTimeUnitChange}
              className="w-[4.75rem] shrink-0"
              compact
            />
          </>
        )}
      </div>
    </div>
  );
}

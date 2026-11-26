import { cn } from '@/utils/cn';

export interface RangeSliderProps {
  min: number;
  max: number;
  value: [number, number];
  onChange: (value: [number, number]) => void;
  step?: number;
  unit?: string;
  className?: string;
}

export function RangeSlider({
  min,
  max,
  value,
  onChange,
  step = 1,
  unit = '€',
  className,
}: RangeSliderProps) {
  const [minVal, maxVal] = value;

  const handleMinChange = (nextMin: number) => {
    const clamped = Math.min(nextMin, maxVal - step);
    onChange([Math.max(min, clamped), maxVal]);
  };

  const handleMaxChange = (nextMax: number) => {
    const clamped = Math.max(nextMax, minVal + step);
    onChange([minVal, Math.min(max, clamped)]);
  };

  const rangeSpan = Math.max(1, max - min);
  const leftPct = ((minVal - min) / rangeSpan) * 100;
  const rightPct = 100 - ((maxVal - min) / rangeSpan) * 100;

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex items-center justify-between text-xs font-medium text-gray-700">
        <span>
          {minVal}
          {unit}
        </span>
        <span>
          {maxVal}
          {unit}
        </span>
      </div>

      <div className="relative h-6 flex items-center">
        <div className="h-1 w-full bg-gray-200 relative">
          <div
            className="absolute top-0 bottom-0 bg-black"
            style={{ left: `${leftPct}%`, right: `${rightPct}%` }}
          />
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={minVal}
          onChange={(e) => handleMinChange(Number(e.target.value))}
          aria-label="Precio mínimo"
          className="pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-black [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow"
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={maxVal}
          onChange={(e) => handleMaxChange(Number(e.target.value))}
          aria-label="Precio máximo"
          className="pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-black [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow"
        />
      </div>
    </div>
  );
}

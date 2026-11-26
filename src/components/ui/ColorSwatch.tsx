import { cn } from '@/utils/cn';

export interface ColorOption {
  name: string;
  hex?: string;
}

export interface ColorSwatchProps {
  colors: ColorOption[];
  selectedColor?: string;
  onSelect?: (colorName: string) => void;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function ColorSwatch({
  colors,
  selectedColor,
  onSelect,
  size = 'md',
  className,
}: ColorSwatchProps) {
  const sizeClass = {
    sm: 'h-3.5 w-3.5',
    md: 'h-6 w-6',
    lg: 'h-8 w-8',
  }[size];

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      {colors.map((color) => {
        const isSelected =
          selectedColor?.toLowerCase() === color.name.toLowerCase();
        return (
          <button
            key={color.name}
            type="button"
            title={color.name}
            aria-label={`Color ${color.name}`}
            aria-pressed={isSelected}
            onClick={(e) => {
              e.stopPropagation();
              onSelect?.(color.name);
            }}
            className={cn(
              'rounded-full border transition-all duration-150 focus:outline-none',
              sizeClass,
              isSelected
                ? 'ring-2 ring-black ring-offset-2 border-black'
                : 'border-gray-300 hover:scale-110'
            )}
            style={{ backgroundColor: color.hex ?? '#000000' }}
          />
        );
      })}
    </div>
  );
}

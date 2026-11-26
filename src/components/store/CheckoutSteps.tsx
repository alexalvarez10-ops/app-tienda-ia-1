import { Check } from 'lucide-react';

export interface CheckoutStepItem {
  number: 1 | 2 | 3 | 4;
  label: string;
}

const STEPS: CheckoutStepItem[] = [
  { number: 1, label: 'Resumen' },
  { number: 2, label: 'Datos' },
  { number: 3, label: 'Pago' },
  { number: 4, label: 'Confirmación' },
];

interface CheckoutStepsProps {
  currentStep: 1 | 2 | 3 | 4;
}

export function CheckoutSteps({ currentStep }: CheckoutStepsProps) {
  return (
    <nav aria-label="Progreso del checkout" className="w-full py-4">
      <ol className="flex items-center justify-between max-w-2xl mx-auto">
        {STEPS.map((step, index) => {
          const isCompleted = currentStep > step.number;
          const isActive = currentStep === step.number;

          return (
            <li
              key={step.number}
              className={`flex items-center ${index < STEPS.length - 1 ? 'flex-1' : ''}`}
            >
              <div className="flex flex-col items-center">
                <div
                  className={`w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center text-xs sm:text-sm font-semibold border transition-colors ${
                    isCompleted
                      ? 'bg-black text-white border-black'
                      : isActive
                        ? 'bg-black text-white border-black ring-2 ring-black ring-offset-2'
                        : 'bg-white text-gray-400 border-gray-300'
                  }`}
                >
                  {isCompleted ? <Check className="w-4 h-4" /> : step.number}
                </div>
                <span
                  className={`mt-2 text-[11px] sm:text-xs font-medium tracking-wide uppercase ${
                    isActive || isCompleted ? 'text-black' : 'text-gray-400'
                  }`}
                >
                  {step.label}
                </span>
              </div>

              {index < STEPS.length - 1 && (
                <div
                  className={`flex-1 h-[1px] mx-2 sm:mx-4 -mt-5 transition-colors ${
                    currentStep > step.number ? 'bg-black' : 'bg-gray-300'
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export default CheckoutSteps;

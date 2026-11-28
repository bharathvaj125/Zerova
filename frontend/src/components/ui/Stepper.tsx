import type { ReactNode } from "react";

export interface StepperStep {
  label: ReactNode;
  description?: ReactNode;
}

export interface StepperProps {
  steps: StepperStep[];
  /** Zero-based index of the current step. */
  activeStep: number;
  onStepClick?: (stepIndex: number) => void;
  orientation?: "horizontal" | "vertical";
  className?: string;
}

export function Stepper({ steps, activeStep, onStepClick, orientation = "horizontal", className = "" }: StepperProps) {
  const vertical = orientation === "vertical";

  return (
    <ol aria-label="Progress" className={`flex ${vertical ? "flex-col" : "flex-col sm:flex-row"} ${className}`}>
      {steps.map((step, index) => {
        const complete = index < activeStep;
        const current = index === activeStep;
        const content = (
          <>
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${
              complete ? "border-brand bg-brand text-white" : current ? "border-brand bg-brand-light text-brand" : "border-slate-300 bg-white text-slate-500"
            }`} aria-hidden="true">
              {complete ? "✓" : index + 1}
            </span>
            <span className="min-w-0 bg-white pr-2 text-left">
              <span className={`block text-sm font-medium ${current ? "text-brand" : "text-ink"}`}>{step.label}</span>
              {step.description && <span className="mt-0.5 block text-xs text-muted">{step.description}</span>}
            </span>
          </>
        );

        return (
          <li key={index} className={`relative flex min-w-0 flex-1 ${vertical ? "pb-6 last:pb-0" : "pb-4 sm:pb-0"}`}>
            {index < steps.length - 1 && (
              <span aria-hidden="true" className={`absolute bg-slate-200 ${vertical ? "left-4 top-8 h-[calc(100%-2rem)] w-px" : "left-8 right-0 top-4 hidden h-px sm:block"}`} />
            )}
            {onStepClick ? (
              <button
                type="button"
                onClick={() => onStepClick(index)}
                aria-current={current ? "step" : undefined}
                className={`relative z-10 flex min-w-0 items-start gap-3 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${vertical ? "w-full" : "sm:pr-3"}`}
              >
                {content}
              </button>
            ) : (
              <div aria-current={current ? "step" : undefined} className={`relative z-10 flex min-w-0 items-start gap-3 ${vertical ? "w-full" : "sm:pr-3"}`}>
                {content}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

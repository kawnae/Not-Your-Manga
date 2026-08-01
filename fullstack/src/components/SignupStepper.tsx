import { cn } from "@/lib/utils";
import {
  Stepper,
  StepperIndicator,
  StepperItem,
  StepperTitle,
  StepperTrigger,
} from "@/components/ui/stepper";

const SIGNUP_STEPS = [
  { step: 1 as const, title: "Account Details" },
  { step: 2 as const, title: "Profile Setup" },
];

export type SignupStepperProgress = "empty" | "full";
export type SignupStepperDirection = "forward" | "backward" | null;

type SignupStepperProps = {
  /** Form content step (source of truth for which fields show). */
  formStep: 1 | 2;
  /** Visual stepper highlight; may lag formStep during forward animation. */
  visualStep: 1 | 2;
  progress: SignupStepperProgress;
  direction: SignupStepperDirection;
  canSelectStep2: boolean;
  onSelectStep: (step: 1 | 2) => void;
};

/**
 * Two-step Sign-up progress with a layered scaleX connector animation.
 * Decorative motion only — form step is controlled by the parent.
 */
export function SignupStepper({
  formStep,
  visualStep,
  progress,
  direction,
  canSelectStep2,
  onSelectStep,
}: SignupStepperProps) {
  return (
    <Stepper
      value={visualStep}
      onValueChange={(step) => {
        if (step === 1 || step === 2) onSelectStep(step);
      }}
      className="nym-signup-stepper w-full"
      data-progress={progress}
      data-direction={direction ?? undefined}
      aria-label="Account creation steps"
    >
      {SIGNUP_STEPS.map(({ step, title }) => (
        <StepperItem
          key={step}
          step={step}
          completed={step === 1 && formStep === 2}
          className="relative flex-1 !flex-col"
          disabled={step === 2 && !canSelectStep2}
          data-step={step}
        >
          <StepperTrigger
            className={cn(
              "flex-col gap-3",
              step === 2 && "disabled:opacity-100",
            )}
            aria-current={formStep === step ? "step" : undefined}
          >
            <StepperIndicator
              className={cn(
                "nym-signup-stepper__indicator",
                step === 2 &&
                  "data-[state=completed]:bg-muted data-[state=completed]:text-muted-foreground",
              )}
            />
            <div className="space-y-0.5 px-2">
              <StepperTitle
                className={cn(
                  "nym-signup-stepper__title text-muted-foreground transition-colors dark:text-[#a3a3a3]",
                  step === 2
                    ? "group-data-[state=active]/step:text-foreground dark:group-data-[state=active]/step:text-white group-data-[state=completed]/step:text-muted-foreground dark:group-data-[state=completed]/step:text-[#a3a3a3]"
                    : "group-data-[state=active]/step:text-foreground dark:group-data-[state=active]/step:text-white group-data-[state=completed]/step:text-foreground dark:group-data-[state=completed]/step:text-white",
                )}
              >
                {title}
              </StepperTitle>
            </div>
          </StepperTrigger>

          {step === 1 ? (
            <div
              className="nym-signup-stepper__connector absolute inset-x-0 top-3 left-[calc(50%+0.75rem+0.125rem)] -order-1 m-0 -translate-y-1/2 w-[calc(100%-1.5rem-0.25rem)]"
              aria-hidden="true"
            >
              <span className="nym-signup-stepper__connector-base" />
              <span
                className="nym-signup-stepper__connector-progress"
                data-state={progress}
                data-direction={direction ?? undefined}
              />
            </div>
          ) : null}
        </StepperItem>
      ))}
    </Stepper>
  );
}

export const SIGNUP_STEPPER_LINE_MS = 140;

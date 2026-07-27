import { useId } from "react";

import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import {
  formatSuspensionConfirmation,
  formatSuspensionTimezoneLabel,
  localDateTimeFromPreset,
  SUSPENSION_DURATION_PRESETS,
  type SuspensionDurationPresetId,
  validateSuspensionLocalDateTime,
} from "@/features/community/suspension-datetime";

type SuspensionUntilFieldProps = {
  preset: SuspensionDurationPresetId;
  localValue: string;
  onPresetChange: (preset: SuspensionDurationPresetId) => void;
  onLocalValueChange: (value: string) => void;
};

export function SuspensionUntilField({
  preset,
  localValue,
  onPresetChange,
  onLocalValueChange,
}: SuspensionUntilFieldProps) {
  const inputId = useId();
  const helperId = useId();
  const errorId = useId();
  const confirmationId = useId();
  const validation = validateSuspensionLocalDateTime(localValue);
  const confirmation =
    validation.ok === true
      ? formatSuspensionConfirmation(validation.utcIso)
      : null;

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label>Duration</Label>
        <ToggleGroup
          type="single"
          value={preset}
          onValueChange={(value) => {
            if (!value) return;
            const nextPreset = value as SuspensionDurationPresetId;
            onPresetChange(nextPreset);
            if (nextPreset !== "custom") {
              onLocalValueChange(localDateTimeFromPreset(nextPreset));
            }
          }}
          className="flex flex-wrap justify-start gap-2"
          aria-label="Suspension duration presets"
        >
          {SUSPENSION_DURATION_PRESETS.map((item) => (
            <ToggleGroupItem
              key={item.id}
              value={item.id}
              aria-label={item.label}
              className="min-w-[5.5rem] px-3"
            >
              {item.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className="space-y-2">
        <Label htmlFor={inputId}>Suspended until</Label>
        <input
          id={inputId}
          type="datetime-local"
          value={localValue}
          onChange={(event) => {
            onLocalValueChange(event.target.value);
            onPresetChange("custom");
          }}
          aria-describedby={
            validation.ok === false
              ? `${helperId} ${errorId}`
              : confirmation
                ? `${helperId} ${confirmationId}`
                : helperId
          }
          aria-invalid={validation.ok === false}
          className={cn(
            "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            validation.ok === false && "border-destructive",
          )}
        />
        <p id={helperId} className="font-meta text-xs text-muted-foreground">
          {formatSuspensionTimezoneLabel()}
        </p>
        {validation.ok === false ? (
          <p
            id={errorId}
            role="alert"
            aria-live="polite"
            className="text-sm text-destructive"
          >
            {validation.message}
          </p>
        ) : null}
        {confirmation ? (
          <p
            id={confirmationId}
            className="rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground"
          >
            {confirmation}
            <span className="mt-1 block font-meta text-xs text-muted-foreground">
              {formatSuspensionTimezoneLabel()}
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

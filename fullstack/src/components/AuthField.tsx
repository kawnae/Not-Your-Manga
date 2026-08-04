import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { Eye, EyeOff } from "lucide-react";

import { cn } from "@/lib/utils";

type AuthFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "id" | "className" | "type" | "placeholder"
> & {
  id?: string;
  label: string;
  type?: "text" | "email" | "password" | "url" | "tel" | "search";
  /** Show a password visibility toggle (forces password/text switching). */
  passwordToggle?: boolean;
  description?: ReactNode;
  /** Field-level error — same size as description, red; replaces description when set. */
  error?: string | null;
  invalid?: boolean;
  className?: string;
  inputClassName?: string;
};

/**
 * Underline auth field with Fluent-style floating label.
 * Floating uses focus, controlled value, :placeholder-shown, and autofill.
 */
export function AuthField({
  id: idProp,
  label,
  type = "text",
  passwordToggle = false,
  description,
  error = null,
  invalid = false,
  className,
  inputClassName,
  value,
  disabled,
  required,
  "aria-describedby": ariaDescribedBy,
  ...inputProps
}: AuthFieldProps) {
  const reactId = useId();
  const id = idProp ?? `auth-field-${reactId}`;
  const message = error?.trim() ? error : description;
  const isError = Boolean(error?.trim());
  const descriptionId = message ? `${id}-description` : undefined;
  const [showPassword, setShowPassword] = useState(false);

  const inputType =
    passwordToggle && showPassword
      ? "text"
      : passwordToggle
        ? "password"
        : type;

  const filled = typeof value === "string" ? value.length > 0 : Boolean(value);
  const showInvalid = invalid || isError;

  const describedBy =
    [ariaDescribedBy, descriptionId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("nym-auth-field", className)}>
      <div className="nym-auth-field-control">
        <input
          {...inputProps}
          id={id}
          type={inputType}
          value={value}
          disabled={disabled}
          required={required}
          placeholder=" "
          aria-invalid={showInvalid || undefined}
          aria-describedby={describedBy}
          data-filled={filled ? "true" : undefined}
          className={cn(
            "nym-auth-field-input",
            passwordToggle && "nym-auth-field-input--with-toggle",
            inputClassName,
          )}
        />
        <label htmlFor={id} className="nym-auth-field-label">
          {label}
          {required ? <span className="sr-only"> (required)</span> : null}
        </label>
        {passwordToggle ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowPassword((v) => !v)}
            className="nym-auth-field-toggle"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? (
              <EyeOff className="size-4" strokeWidth={1.75} />
            ) : (
              <Eye className="size-4" strokeWidth={1.75} />
            )}
          </button>
        ) : null}
      </div>
      {message ? (
        <p
          id={descriptionId}
          className={cn(
            "nym-auth-field-description",
            isError && "nym-auth-field-error",
          )}
          role={isError ? "alert" : undefined}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}

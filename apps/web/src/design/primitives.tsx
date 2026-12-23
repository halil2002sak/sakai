import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "primary" | "ghost";
  size?: "md" | "sm";
  icon?: ReactNode;
};

export function Button({ variant = "default", size = "md", icon, children, className, ...rest }: ButtonProps) {
  return (
    <button type="button" className={cx("btn", className)} data-variant={variant} data-size={size} {...rest}>
      {icon}
      {children}
    </button>
  );
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  active?: boolean;
  children: ReactNode;
};

export function IconButton({ label, active, children, className, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={cx("icon-btn", className)}
      data-active={active ? "true" : undefined}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx("input", className)} {...rest} />;
}

export function Segmented<T extends string>(props: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="group">
      {props.options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="segmented__item"
          data-active={option.value === props.value ? "true" : undefined}
          onClick={() => props.onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <span className="kbd">{children}</span>;
}

export function Page(props: { narrow?: boolean; children: ReactNode }) {
  return (
    <div className="scroll">
      <div className={cx("page", props.narrow && "page__narrow")}>{props.children}</div>
    </div>
  );
}

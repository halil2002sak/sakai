// ui.tsx - kucuk arayuz parcalari
import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { Close } from "./icons";

export function Segmented<T extends string>(props: {
  value: T;
  options: { value: T; label: string; title?: string }[];
  onChange: (v: T) => void;
  size?: "sm" | "md";
  label?: string;
  disabled?: boolean;
}) {
  return (
    <div className={`seg ${props.size ?? "md"}`} role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={props.value === o.value ? "on" : ""}
          title={o.title ?? o.label}
          disabled={props.disabled}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch(props: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  title?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      aria-label={props.label ?? props.title}
      title={props.title ?? props.label}
      className={`sw ${props.checked ? "on" : ""}`}
      disabled={props.disabled}
      onClick={() => props.onChange(!props.checked)}
    >
      <span className="sw-nokta" />
    </button>
  );
}

export function IconBtn(props: {
  onClick: () => void;
  title: string;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={`ui-iconbtn ${props.active ? "aktif" : ""} ${props.className ?? ""}`}
      data-on={props.active ? "1" : undefined}
      title={props.title}
      aria-label={props.title}
      onClick={props.onClick}
      disabled={props.disabled}
    >
      {props.children}
    </button>
  );
}

export function Sheet(props: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  wide?: boolean;
  closeLabel: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!props.open) return;
    const dinle = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", dinle);
    return () => window.removeEventListener("keydown", dinle);
  }, [props.open, props.onClose]);

  if (!props.open) return null;

  return (
    <div
      className="perde"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div className={`sayfa ${props.wide ? "genis" : ""}`} role="dialog" aria-label={props.title}>
        <header className="sayfa-ust">
          <div>
            <h2>{props.title}</h2>
            {props.subtitle && <p>{props.subtitle}</p>}
          </div>
          <IconBtn title={props.closeLabel} onClick={props.onClose}>
            <Close />
          </IconBtn>
        </header>
        <div className="sayfa-govde">{props.children}</div>
      </div>
    </div>
  );
}

export function Field(props: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="alan">
      <div className="alan-ust">
        <span>{props.label}</span>
        {props.hint && <em>{props.hint}</em>}
      </div>
      {props.children}
    </div>
  );
}

export function Cycle<T extends string>(props: {
  label: string;
  value: T;
  options: { value: T; label: string; title?: string }[];
  onChange: (v: T) => void;
}) {
  const i = Math.max(0, props.options.findIndex((o) => o.value === props.value));
  const simdiki = props.options[i]!;
  const sonraki = props.options[(i + 1) % props.options.length]!;

  return (
    <button
      type="button"
      className={`cyc v-${props.value}`}
      title={`${props.label}: ${simdiki.title ?? simdiki.label} → ${sonraki.title ?? sonraki.label}`}
      onClick={() => props.onChange(sonraki.value)}
    >
      <span className="cyc-ad">{props.label}</span>
      <span className="cyc-deger">{simdiki.label}</span>
    </button>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}

/** Kural tabanlı buton: görünüm "data-variant" + "data-size" ile seçilir; renkler temadan gelir. */
export function Btn(props: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "ghost" | "primary" | "danger" | "on";
  size?: "sm" | "md" | "lg";
  square?: boolean;
  children?: ReactNode;
}) {
  const { variant = "default", size = "md", square, className = "", children, ...rest } = props;
  return (
    <button
      type="button"
      className={`ui-btn ${className}`}
      data-variant={variant}
      data-size={size}
      data-square={square ? "1" : undefined}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Kural tabanlı giriş alanı. */
export function Input(props: InputHTMLAttributes<HTMLInputElement> & { size?: "sm" | "md" }) {
  const { size = "md", className = "", ...rest } = props;
  return <input className={`ui-input ${className}`} data-size={size} {...rest} />;
}

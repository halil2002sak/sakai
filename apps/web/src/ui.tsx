// ui.tsx - kucuk arayuz parcalari (monocolor bilesenleri uzerine ince sarmalayicilar).
// Sakai API'si korunur (Btn variant/size/square, Input size, Switch, Segmented, IconBtn, Kbd);
// gorunum/renk/tipografi monocolor'dan gelir.
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import {
  Button as McButton,
  CheckIcon,
  ChevronDownIcon,
  IconButton as McIconButton,
  Input as McInput,
  Kbd as McKbd,
  Segmented as McSegmented,
  Select as McSelect,
  Switch as McSwitch,
  Textarea as McTextarea,
  cn,
} from "monocolor/react";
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
    <McSegmented
      value={props.value}
      onChange={props.onChange}
      size={props.size ?? "md"}
      label={props.label}
      disabled={props.disabled}
      items={props.options.map((o) => ({
        value: o.value,
        label: o.label,
        title: o.title ?? o.label,
        disabled: props.disabled,
      }))}
    />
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
    <McSwitch
      checked={props.checked}
      onCheckedChange={props.onChange}
      disabled={props.disabled}
      aria-label={props.label ?? props.title}
      title={props.title ?? props.label}
    />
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
    <McIconButton
      label={props.title}
      variant={props.active ? "secondary" : "ghost"}
      size="sm"
      className={props.className}
      data-on={props.active ? "1" : undefined}
      onClick={props.onClick}
      disabled={props.disabled}
    >
      {props.children}
    </McIconButton>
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

export function Kbd({ children }: { children: ReactNode }) {
  return <McKbd>{children}</McKbd>;
}

const BTN_VARYANT = {
  default: "secondary",
  ghost: "ghost",
  primary: "primary",
  danger: "danger",
  on: "secondary",
} as const;

/** Kural tabanli buton: sakai API'si (variant/size/square) -> monocolor Button. */
export function Btn(props: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "ghost" | "primary" | "danger" | "on";
  size?: "sm" | "md" | "lg";
  square?: boolean;
  children?: ReactNode;
}) {
  const { variant = "default", size = "md", square, className = "", children, ...rest } = props;
  const boyutSinif =
    size === "sm"
      ? "h-6 px-2 text-[10.5px] gap-1 rounded-md"
      : size === "lg"
        ? "h-8 px-3.5 text-xs gap-1.5 rounded-lg"
        : "h-7 px-3 text-[11.5px] gap-1.5 rounded-[7px]";
  const kareSinif = square ? (size === "sm" ? "w-6 px-0" : size === "lg" ? "w-8 px-0" : "w-7 px-0") : "";
  return (
    <McButton
      variant={BTN_VARYANT[variant]}
      size="sm"
      className={cn(boyutSinif, kareSinif, className)}
      data-variant={variant}
      data-size={size}
      data-square={square ? "1" : undefined}
      {...rest}
    >
      {children}
    </McButton>
  );
}

/** Kural tabanli giris alani: sakai API'si -> monocolor Input. */
export function Input(props: Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & { size?: "sm" | "md" }) {
  const { size = "md", className = "", ...rest } = props;
  const boyutSinif = size === "sm" ? "h-6 px-[7px] text-[11px] rounded-md" : "h-7 px-[9px] text-[11.5px] rounded-md";
  return <McInput boyut={size === "sm" ? "sm" : "md"} className={cn(boyutSinif, className)} {...rest} />;
}

/** Kural tabanli secim alani: sakai API'si -> monocolor Select. */
export function Select(props: Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> & { size?: "sm" | "md" }) {
  const { size = "md", className = "", ...rest } = props;
  const boyutSinif = size === "sm" ? "h-6 px-[7px] text-[11px] rounded-md" : "h-7 px-[9px] text-[11.5px] rounded-md";
  return <McSelect boyut={size === "sm" ? "sm" : "md"} className={cn(boyutSinif, className)} {...rest} />;
}

/** Kural tabanli metin alani: sakai API'si -> monocolor Textarea. */
export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { className = "", ...rest } = props;
  return <McTextarea className={cn("rounded-md text-[12px] leading-relaxed", className)} {...rest} />;
}

/** Ozel acilir liste: isletim sisteminin ham select menusu yerine uygulama diliyle menu. */
export function Secim(props: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  size?: "sm" | "md";
  disabled?: boolean;
  title?: string;
  label?: string;
  className?: string;
}) {
  const [acik, setAcik] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const secili = props.options.find((o) => o.value === props.value);
  const boyut = props.size === "sm" ? "h-6 px-2 text-[10.5px]" : "h-7 px-2 text-[11px]";

  useEffect(() => {
    if (!acik) return;
    const kapat = (e: PointerEvent) => {
      if (ref.current && e.target instanceof Node && ref.current.contains(e.target)) return;
      setAcik(false);
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAcik(false);
    };
    window.addEventListener("pointerdown", kapat, true);
    window.addEventListener("keydown", tus);
    return () => {
      window.removeEventListener("pointerdown", kapat, true);
      window.removeEventListener("keydown", tus);
    };
  }, [acik]);

  return (
    <div ref={ref} className={`relative inline-flex min-w-0 ${props.className ?? ""}`}>
      <button
        type="button"
        disabled={props.disabled}
        title={props.title}
        aria-label={props.label ?? props.title}
        aria-haspopup="listbox"
        aria-expanded={acik}
        onClick={() => setAcik((v) => !v)}
        className={`flex w-full min-w-0 items-center gap-1.5 rounded-md border border-border bg-bg-2 text-text outline-none transition-colors hover:border-border-strong disabled:pointer-events-none disabled:opacity-50 ${boyut}`}
      >
        <span className="min-w-0 flex-1 truncate text-left">{secili?.label ?? props.value}</span>
        <ChevronDownIcon size="xs" className="shrink-0 text-faint" />
      </button>
      {acik && (
        <div
          role="listbox"
          className="absolute right-0 top-full z-[90] mt-1 flex w-max min-w-full max-w-[260px] flex-col rounded-lg border border-border bg-surface p-1"
        >
          {props.options.map((o) => {
            const aktif = o.value === props.value;
            return (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={aktif}
                onClick={() => {
                  props.onChange(o.value);
                  setAcik(false);
                }}
                className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11.5px] transition-colors ${
                  aktif ? "bg-surface-2 text-text" : "text-muted hover:bg-surface-2 hover:text-text"
                }`}
              >
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {aktif && <CheckIcon size="xs" className="shrink-0 text-accent" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from "react";

export interface DropdownOption {
  value: string;
  label: string;
}

interface DropdownProps {
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
  align?: "left" | "right";
  disabled?: boolean;
}

/** Themed dropdown that replaces the native <select> popup (square, system-coloured). */
export function Dropdown({
  value,
  options,
  onChange,
  ariaLabel,
  className,
  align = "left",
  disabled = false,
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDocDown, true);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDocDown, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const active = options.find((o) => o.value === value) ?? options[0];

  return (
    <div
      className={`idd ${open ? "is-open" : ""} ${align === "right" ? "idd--right" : ""} ${
        className ?? ""
      }`}
      ref={ref}
    >
      <button
        type="button"
        className="idd__btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="idd__value">{active?.label ?? ""}</span>
        <svg
          className="idd__chev"
          viewBox="0 0 24 24"
          width="11"
          height="11"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="idd__menu" role="listbox" aria-label={ariaLabel}>
          {options.map((o) => {
            const selected = o.value === value;
            return (
              <button
                type="button"
                key={o.value}
                role="option"
                aria-selected={selected}
                className={`idd__opt ${selected ? "is-selected" : ""}`}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
              >
                <span className="idd__opt-label">{o.label}</span>
                {selected && (
                  <svg
                    className="idd__check"
                    viewBox="0 0 24 24"
                    width="13"
                    height="13"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m4.5 12.5 5 5 10-11" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

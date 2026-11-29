"use client";

import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * One dropdown look for the whole app. Radix Select underneath (keyboard, typeahead,
 * screen readers, works inside dialogs and on touch) styled like our inputs.
 */

export interface SelectOption {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
}

// Radix forbids "" as an item value; native <option value=""> is common ("All", "None").
const EMPTY = "__kt_empty__";
const toRadix = (v: string | undefined) => (v === undefined ? undefined : v === "" ? EMPTY : v);
const fromRadix = (v: string) => (v === EMPTY ? "" : v);

export const selectTriggerClass =
  "group/select flex h-10 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border border-input bg-card px-3.5 text-left text-sm transition-[border-color,box-shadow,background-color] duration-200 hover:border-foreground/25 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-foreground/6 focus-visible:border-foreground/50 data-[state=open]:border-foreground/50 data-[state=open]:ring-4 data-[state=open]:ring-foreground/6 disabled:cursor-not-allowed disabled:opacity-50 data-[placeholder]:text-muted-foreground/70 [&>span]:min-w-0 [&>span]:truncate";

export interface SelectProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (v: string) => void;
  options: SelectOption[];
  placeholder?: string;
  name?: string;
  id?: string;
  className?: string;
  contentClassName?: string;
  disabled?: boolean;
  required?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
}

export function Select({
  value,
  defaultValue,
  onValueChange,
  options,
  placeholder = "Select…",
  name,
  id,
  className,
  contentClassName,
  disabled,
  required,
  ...aria
}: SelectProps) {
  return (
    <SelectPrimitive.Root
      value={toRadix(value)}
      defaultValue={toRadix(defaultValue)}
      onValueChange={(v) => onValueChange?.(fromRadix(v))}
      name={name}
      disabled={disabled}
      required={required}
    >
      <SelectPrimitive.Trigger id={id} className={cn(selectTriggerClass, className)} {...aria}>
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon asChild>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]/select:rotate-180" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          collisionPadding={12}
          className={cn(
            "kt-pop relative z-[70] max-h-[min(20rem,var(--radix-select-content-available-height))] min-w-[max(var(--radix-select-trigger-width),9rem)] max-w-[calc(100vw-1.5rem)] origin-[var(--radix-select-content-transform-origin)] overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-[0_16px_48px_-12px_rgb(0_0_0/0.25)]",
            contentClassName,
          )}
        >
          <SelectPrimitive.ScrollUpButton className="flex h-6 cursor-default items-center justify-center text-muted-foreground">
            <ChevronUp className="size-4" />
          </SelectPrimitive.ScrollUpButton>
          <SelectPrimitive.Viewport className="p-1.5">
            {options.map((o) => (
              <SelectPrimitive.Item
                key={o.value}
                value={o.value === "" ? EMPTY : o.value}
                disabled={o.disabled}
                className="relative flex min-h-9 cursor-pointer select-none items-center rounded-lg py-1.5 pl-8 pr-3 text-sm outline-none transition-colors data-[highlighted]:bg-accent data-[state=checked]:font-medium data-[disabled]:pointer-events-none data-[disabled]:opacity-40"
              >
                <SelectPrimitive.ItemIndicator className="absolute left-2.5 flex items-center">
                  <Check className="size-3.5" strokeWidth={2.5} />
                </SelectPrimitive.ItemIndicator>
                <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className="flex h-6 cursor-default items-center justify-center text-muted-foreground">
            <ChevronDown className="size-4" />
          </SelectPrimitive.ScrollDownButton>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

/** Collect <option> elements (also inside arrays / fragments) into options. */
function collectOptions(children: React.ReactNode, out: SelectOption[] = []): SelectOption[] {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const el = child as React.ReactElement<{ value?: string | number; disabled?: boolean; children?: React.ReactNode }>;
    if (el.type === React.Fragment || el.type === "optgroup") {
      collectOptions(el.props.children, out);
      return;
    }
    if (el.type === "option") {
      const label = el.props.children;
      const value = el.props.value ?? (typeof label === "string" ? label : "");
      out.push({ value: String(value), label, disabled: el.props.disabled });
    }
  });
  return out;
}

type NativeSelectProps = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "value" | "defaultValue"> & {
  value?: string | number;
  defaultValue?: string | number;
  placeholder?: string;
};

/**
 * Drop-in replacement for a native <select>: same props and `<option>` children,
 * `onChange(e)` still receives `e.target.value`, but it renders the shared dropdown.
 */
export function NativeSelect({ children, value, defaultValue, onChange, placeholder, className, id, name, disabled, required, ...rest }: NativeSelectProps) {
  const options = collectOptions(children);
  const emit = (v: string) => {
    const target = { value: v, name } as EventTarget & HTMLSelectElement;
    onChange?.({ target, currentTarget: target } as React.ChangeEvent<HTMLSelectElement>);
  };
  return (
    <Select
      id={id}
      name={name}
      value={value === undefined ? undefined : String(value)}
      defaultValue={defaultValue === undefined ? undefined : String(defaultValue)}
      onValueChange={emit}
      options={options}
      placeholder={placeholder}
      className={className}
      disabled={disabled}
      required={required}
      aria-label={rest["aria-label"]}
      aria-labelledby={rest["aria-labelledby"]}
      aria-describedby={rest["aria-describedby"]}
      aria-invalid={rest["aria-invalid"] as SelectProps["aria-invalid"]}
    />
  );
}

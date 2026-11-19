"use client";
import { useFormContext, type FieldValues, type Path } from "react-hook-form";
import { Input } from "@/components/ui/input";
import type { ComponentProps } from "react";
export function TextField<T extends FieldValues>({
  name,
  label,
  required,
  ...props
}: Omit<ComponentProps<"input">, "name"> & { name: Path<T>; label: string }) {
  const { register, getFieldState, formState } = useFormContext<T>();
  const { error } = getFieldState(name, formState);
  const id = props.id || name;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block w-fit text-sm font-medium">
        {label}
        {required && <span className="ml-1 text-red-600">*</span>}
      </label>
      <Input
        {...props}
        {...register(name)}
        id={id}
        aria-invalid={!!error}
        aria-required={required}
        aria-describedby={error ? id + "-error" : undefined}
      />
      {error && (
        <p id={id + "-error"} role="alert" className="text-xs text-red-600">
          {error.message}
        </p>
      )}
    </div>
  );
}

"use client";
import { useState, type FormEvent } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { ApiError } from "@/components/feedback/api-error";
import { useIdempotentAction } from "@/hooks/use-idempotent-action";
import { Feedback, Field } from "./admin-ui";

export function ReasonAction({
  scope,
  label,
  description,
  success,
  danger,
  onSubmit,
}: {
  scope: string;
  label: string;
  description: string;
  success: string;
  danger?: boolean;
  onSubmit: (reason: string, key: string) => Promise<unknown>;
}) {
  const once = useIdempotentAction(scope);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<unknown>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = reason.trim();
    if (!value || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await once({ scope, reason: value }, (key) => onSubmit(value, key));
      setDone(true);
      setOpen(false);
      setReason("");
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <Button
          variant={danger ? "danger" : "outline"}
          onClick={() => {
            setDone(false);
            setOpen(true);
          }}
        >
          {label}
        </Button>
      </div>
      {done && <Feedback>{success}</Feedback>}
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) setOpen(value);
        }}
        title={label}
        description={description}
      >
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <Field label="Lý do">
            <Textarea
              required
              maxLength={255}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={busy}
            />
          </Field>
          <ApiError error={error} />
          <div className="flex justify-end gap-2">
            <Button onClick={() => setOpen(false)} disabled={busy}>
              Quay lại
            </Button>
            <Button
              type="submit"
              variant={danger ? "danger" : "primary"}
              loading={busy}
              disabled={!reason.trim()}
            >
              Xác nhận
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

"use client";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { ApiError } from "@/components/feedback/api-error";
import { useIdempotentAction } from "@/hooks/use-idempotent-action";
import {
  useSetAdminRoomActiveMutation,
  useCreateAdminRoomMutation,
  useEditAdminRoomMutation,
  type RoomValues,
  type VersionedRoom,
} from "../api/admin-catalog-api";
import { Field } from "./admin-ui";
import { lines, validImages } from "../lib/admin-forms";

export function RoomEditor({
  room,
  onDone,
}: {
  room?: VersionedRoom;
  onDone: (message: string) => void;
}) {
  const once = useIdempotentAction("admin:room:create");
  const [create] = useCreateAdminRoomMutation();
  const [edit] = useEditAdminRoomMutation();
  const [busy, setBusy] = useState(false);
  const [validation, setValidation] = useState("");
  const [error, setError] = useState<unknown>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const body = {
      code: String(form.get("code")).trim(),
      description: String(form.get("description")).trim(),
      capacity: Number(form.get("capacity")),
      basePrice: String(form.get("basePrice")),
      amenities: lines(form.get("amenities")),
      imageUrls: lines(form.get("imageUrls")),
    } satisfies RoomValues;
    setError(undefined);
    if (
      !body.code ||
      body.amenities.length > 20 ||
      body.amenities.some((item) => item.length > 120)
    ) {
      setValidation(
        "Nhập mã phòng và tối đa 20 tiện nghi, mỗi tiện nghi tối đa 120 ký tự.",
      );
      return;
    }
    if (!validImages(body.imageUrls)) {
      setValidation(
        "Nhập tối đa 5 đường dẫn ảnh HTTPS, mỗi đường dẫn một dòng.",
      );
      return;
    }
    setValidation("");
    setBusy(true);
    try {
      if (room)
        await edit({ id: room.id, version: room.version, body }).unwrap();
      else await once(body, (key) => create({ body, key }).unwrap());
      onDone(room ? "Đã lưu thông tin phòng." : "Đã tạo phòng.");
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4">
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <Field label="Mã phòng">
          <Input
            name="code"
            required
            maxLength={30}
            defaultValue={room?.code}
          />
        </Field>
        <Field label="Sức chứa">
          <Input
            name="capacity"
            type="number"
            min={1}
            max={10}
            step={1}
            required
            defaultValue={room?.capacity ?? 2}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Giá cơ sở mỗi đêm (VND)">
            <Input
              name="basePrice"
              inputMode="numeric"
              pattern="[1-9][0-9]{0,11}"
              required
              maxLength={12}
              defaultValue={room?.basePrice}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Mô tả">
            <Textarea
              name="description"
              maxLength={2000}
              defaultValue={room?.description}
            />
          </Field>
        </div>
        <Field label="Tiện nghi, mỗi dòng một mục">
          <Textarea
            name="amenities"
            defaultValue={room?.amenities.join("\n")}
          />
        </Field>
        <Field label="Đường dẫn ảnh HTTPS, mỗi dòng một ảnh">
          <Textarea
            name="imageUrls"
            defaultValue={room?.imageUrls.join("\n")}
          />
        </Field>
      </fieldset>
      {validation && (
        <p role="alert" className="text-sm text-danger">
          {validation}
        </p>
      )}
      <ApiError error={error} />
      <div className="flex justify-end">
        <Button type="submit" variant="primary" loading={busy}>
          {room ? "Lưu thông tin" : "Tạo phòng"}
        </Button>
      </div>
    </form>
  );
}

export function ChangeRoomStatus({
  room,
  onDone,
}: {
  room: VersionedRoom;
  onDone: (message: string) => void;
}) {
  const [changeStatus] = useSetAdminRoomActiveMutation();
  const active = !room.active;
  const action = active ? "bật" : "tắt";
  const once = useIdempotentAction("admin:room:status:" + room.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await once({ version: room.version, active }, (key) =>
        changeStatus({
          id: room.id,
          version: room.version,
          active,
          key,
        }).unwrap(),
      );
      onDone("Đã " + action + " phòng " + room.code + ".");
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <ApiError error={error} />
      <div className="flex justify-end">
        <Button
          variant={active ? "primary" : "danger"}
          loading={busy}
          onClick={() => void submit()}
        >
          Xác nhận {action}
        </Button>
      </div>
    </div>
  );
}

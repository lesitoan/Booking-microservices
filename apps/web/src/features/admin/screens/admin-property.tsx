"use client";
import { useState, type FormEvent } from "react";
import { ApiError } from "@/components/feedback/api-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import {
  useAdminPropertyQuery,
  useEditAdminPropertyMutation,
  type VersionedProperty,
} from "../api/admin-catalog-api";
import {
  AdminData,
  AdminHeading,
  Feedback,
  Field,
} from "../components/admin-ui";
import { lines, validImages } from "../lib/admin-forms";

function PropertyForm({
  property,
  reload,
  onSaved,
}: {
  property: VersionedProperty;
  reload: () => unknown;
  onSaved: () => void;
}) {
  const [save, mutation] = useEditAdminPropertyMutation();
  const [validation, setValidation] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.isLoading) return;
    const fields = new FormData(event.currentTarget);
    const body = {
      name: String(fields.get("name")).trim(),
      city: String(fields.get("city")).trim(),
      address: String(fields.get("address")).trim(),
      description: String(fields.get("description")).trim(),
      acceptingBookings: fields.has("acceptingBookings"),
      imageUrls: lines(fields.get("imageUrls")),
    };
    if (!body.name || !body.city || !body.address) {
      setValidation("Điền tên cơ sở, thành phố và địa chỉ.");
      return;
    }
    if (!validImages(body.imageUrls)) {
      setValidation(
        "Nhập tối đa 5 đường dẫn ảnh HTTPS, mỗi đường dẫn một dòng.",
      );
      return;
    }
    setValidation("");
    try {
      await save({ version: property.version, body }).unwrap();
      onSaved();
    } catch {
      /* Mutation cung cấp lỗi để hiển thị trong form. */
    }
  }

  return (
    <form className="space-y-4" onSubmit={(event) => void submit(event)}>
      <fieldset
        className="grid gap-4 sm:grid-cols-2"
        disabled={mutation.isLoading}
      >
        <Field label="Tên cơ sở">
          <Input
            name="name"
            required
            maxLength={120}
            defaultValue={property.name}
          />
        </Field>
        <Field label="Thành phố">
          <Input
            name="city"
            required
            maxLength={100}
            defaultValue={property.city}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Địa chỉ">
            <Input
              name="address"
              required
              maxLength={255}
              defaultValue={property.address}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Mô tả">
            <Textarea
              name="description"
              maxLength={2000}
              defaultValue={property.description}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Đường dẫn ảnh HTTPS, mỗi dòng một ảnh">
            <Textarea
              name="imageUrls"
              defaultValue={property.imageUrls.join("\n")}
            />
          </Field>
        </div>
        <label className="flex min-h-9 w-fit items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            name="acceptingBookings"
            defaultChecked={property.acceptingBookings}
          />
          Nhận đặt phòng mới
        </label>
      </fieldset>
      {validation && (
        <p role="alert" className="text-sm text-danger">
          {validation}
        </p>
      )}
      <ApiError error={mutation.error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" loading={mutation.isLoading}>
          Lưu cài đặt
        </Button>
        {mutation.error ? (
          <Button onClick={() => void reload()}>Tải lại thông tin</Button>
        ) : null}
      </div>
    </form>
  );
}

export function AdminProperty() {
  const query = useAdminPropertyQuery();
  const [saved, setSaved] = useState(false);
  return (
    <>
      <AdminHeading
        title="Cài đặt cơ sở"
        description="Cập nhật hồ sơ cơ sở và trạng thái nhận đặt phòng."
      />
      <Card className="max-w-3xl space-y-4 border-[#dfe7f3]">
        {saved && <Feedback>Đã lưu cài đặt cơ sở.</Feedback>}
        <AdminData
          data={query.currentData}
          error={query.error}
          retry={query.refetch}
        >
          {(property) => (
            <>
              <Badge tone="info">Múi giờ Việt Nam (UTC+7)</Badge>
              <PropertyForm
                key={property.version}
                property={property}
                reload={query.refetch}
                onSaved={() => setSaved(true)}
              />
            </>
          )}
        </AdminData>
      </Card>
    </>
  );
}

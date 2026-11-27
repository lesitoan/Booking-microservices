"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/components/feedback/api-error";
import { Loading, QueryError } from "@/components/feedback/query-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { baseApi } from "@/store/api/base-api";
import { useAppDispatch } from "@/store/hooks";
import { useChangePasswordMutation, useProfileQuery } from "../api/auth-api";
import { sessionCleared } from "../model/auth-slice";

export function ProfileScreen() {
  const profile = useProfileQuery();
  const [changePassword, mutation] = useChangePasswordMutation();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [validation, setValidation] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.reset();
    const form = new FormData(event.currentTarget);
    const currentPassword = String(form.get("currentPassword"));
    const newPassword = String(form.get("newPassword"));
    if (newPassword !== form.get("confirmation")) {
      setValidation("Hai lần nhập mật khẩu mới chưa khớp.");
      return;
    }
    if (newPassword === currentPassword) {
      setValidation("Hãy chọn mật khẩu khác mật khẩu hiện tại.");
      return;
    }
    setValidation("");
    try {
      await changePassword({ currentPassword, newPassword }).unwrap();
    } catch {
      return;
    }
    dispatch(sessionCleared());
    dispatch(baseApi.util.resetApiState());
    router.replace("/login?passwordChanged=1&returnTo=%2Fprofile");
  }

  return (
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold">Hồ sơ của tôi</h1>
      {profile.error ? (
        <QueryError error={profile.error} retry={profile.refetch} />
      ) : !profile.data ? (
        <Loading label="Đang tải hồ sơ..." />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Card className="space-y-4">
            <h2 className="text-lg font-semibold">Thông tin cá nhân</h2>
            <dl className="grid gap-3 text-sm">
              <div>
                <dt className="text-muted">Tên hiển thị</dt>
                <dd className="mt-1 break-words font-medium">
                  {profile.data.data.displayName}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Email</dt>
                <dd className="mt-1 break-words font-medium">
                  {profile.data.data.email}
                </dd>
              </div>
            </dl>
          </Card>
          <Card className="space-y-4">
            <h2 className="text-lg font-semibold">Đổi mật khẩu</h2>
            <p className="text-sm text-muted">
              Sau khi đổi mật khẩu, bạn sẽ cần đăng nhập lại trên mọi thiết bị.
            </p>
            <form
              className="space-y-4"
              onSubmit={(event) => void submit(event)}
            >
              <label className="grid gap-1.5 text-sm font-medium">
                Mật khẩu hiện tại
                <Input
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                  minLength={10}
                  maxLength={128}
                />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Mật khẩu mới (ít nhất 10 ký tự)
                <Input
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={10}
                  maxLength={128}
                />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Nhập lại mật khẩu mới
                <Input
                  name="confirmation"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={10}
                  maxLength={128}
                />
              </label>
              {validation && (
                <p role="alert" className="text-sm text-danger">
                  {validation}
                </p>
              )}
              {mutation.error && <ApiError error={mutation.error} />}
              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  loading={mutation.isLoading}
                >
                  Đổi mật khẩu
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </main>
  );
}

"use client";
import Link from "next/link";
import { FormProvider } from "react-hook-form";
import { BedDouble, CheckCircle2 } from "lucide-react";
import {
  useAuthForm,
  type AuthValues,
} from "@/features/auth/hooks/use-auth-form";
import { TextField } from "@/components/form/text-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiError } from "@/components/feedback/api-error";
export function AuthScreen({ mode }: { mode: "login" | "register" }) {
  const model = useAuthForm(mode);
  const registering = mode === "register";
  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <Card className="space-y-6 p-6 sm:p-8">
        <BedDouble size={30} className="text-primary" aria-hidden />
        <div>
          <h1 className="text-2xl font-semibold">
            {registering ? "Tạo tài khoản" : "Đăng nhập"}
          </h1>
          <p className="mt-2 text-sm text-muted">
            {registering
              ? "Lưu đặt phòng và theo dõi kỳ nghỉ của bạn."
              : "Theo dõi và tiếp tục đặt phòng của bạn."}
          </p>
        </div>
        {model.created ? (
          <div role="status" className="space-y-4">
            <CheckCircle2 className="text-success" aria-hidden />
            <p>Tài khoản đã được tạo. Bạn có thể đăng nhập.</p>
            <Link
              href={"/login?returnTo=" + encodeURIComponent(model.returnTo)}
              className={buttonVariants({ variant: "primary" })}
            >
              Đến đăng nhập
            </Link>
          </div>
        ) : (
          <FormProvider {...model.form}>
            <form onSubmit={model.submit} noValidate className="space-y-5">
              {registering && (
                <TextField<AuthValues>
                  name="displayName"
                  label="Họ và tên"
                  autoComplete="name"
                  placeholder="Nhập họ và tên"
                  required
                  autoFocus
                />
              )}
              <TextField<AuthValues>
                name="email"
                label="Email"
                type="email"
                autoComplete="email"
                placeholder="Nhập địa chỉ email"
                required
                autoFocus={!registering}
              />
              <TextField<AuthValues>
                name="password"
                label="Mật khẩu"
                type="password"
                autoComplete={registering ? "new-password" : "current-password"}
                placeholder={registering ? "Ít nhất 10 ký tự" : "Nhập mật khẩu"}
                required
              />
              <ApiError error={model.error} />
              <Button
                variant="primary"
                type="submit"
                loading={model.busy}
                className="w-full"
              >
                {registering ? "Tạo tài khoản" : "Đăng nhập"}
              </Button>
            </form>
          </FormProvider>
        )}
        <p className="text-sm text-muted">
          {registering ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}
          <Link
            className="inline-flex min-h-11 items-center font-medium text-primary"
            href={
              (registering ? "/login" : "/register") +
              "?returnTo=" +
              encodeURIComponent(model.returnTo)
            }
          >
            {registering ? "Đăng nhập" : "Đăng ký"}
          </Link>
        </p>
      </Card>
    </main>
  );
}

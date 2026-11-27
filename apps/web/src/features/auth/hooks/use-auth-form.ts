"use client";
import { useReducer } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useLoginMutation, useRegisterMutation } from "../api/auth-api";
import { sessionReceived } from "../model/auth-slice";
import { useAppDispatch } from "@/store/hooks";
export type AuthValues = {
  email: string;
  password: string;
  displayName: string;
};
export function safeReturn(value: string | null) {
  return value &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !/[\\\r\n]/.test(value) &&
    !/^\/(login|register)(\?|$)/.test(value)
    ? value
    : "/";
}
export function useAuthForm(mode: "login" | "register") {
  const router = useRouter();
  const params = useSearchParams();
  const dispatch = useAppDispatch();
  const [created, setCreated] = useReducer(() => true, false);
  const [login, loginState] = useLoginMutation();
  const [register, registerState] = useRegisterMutation();
  const schema = z.object({
    email: z.email("Email chưa hợp lệ."),
    password: z
      .string()
      .min(
        mode === "register" ? 10 : 1,
        mode === "register"
          ? "Mật khẩu ít nhất 10 ký tự."
          : "Vui lòng nhập mật khẩu.",
      )
      .max(128, "Mật khẩu tối đa 128 ký tự."),
    displayName:
      mode === "register"
        ? z
            .string()
            .trim()
            .min(1, "Vui lòng nhập họ tên.")
            .max(120, "Họ tên tối đa 120 ký tự.")
        : z.string(),
  });
  const form = useForm<AuthValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "", displayName: "" },
  });
  const returnTo = safeReturn(params.get("returnTo"));
  const submit = form.handleSubmit(async (values) => {
    try {
      if (mode === "register") {
        await register(values).unwrap();
        form.reset();
        setCreated();
      } else {
        const response = await login({
          email: values.email,
          password: values.password,
        }).unwrap();
        dispatch(sessionReceived(response.data));
        router.replace(
          response.data.user.role === "ADMIN" && !params.has("returnTo")
            ? "/admin"
            : returnTo,
        );
      }
    } catch {
      /* Mutation state owns the error; preserve form input. */
    }
  });
  return {
    form,
    submit,
    created,
    returnTo,
    passwordChanged: params.get("passwordChanged") === "1",
    busy: loginState.isLoading || registerState.isLoading,
    error: mode === "login" ? loginState.error : registerState.error,
  };
}

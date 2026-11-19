"use client";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { useLogoutMutation } from "../api/auth-api";
import { sessionCleared } from "../model/auth-slice";
import { restoreSession } from "../model/restore-session";
export function useAuth() {
  const auth = useAppSelector((state) => state.auth);
  const dispatch = useAppDispatch();
  const [logout, logoutState] = useLogoutMutation();
  const signOut = async () => {
    await logout().unwrap();
    dispatch(sessionCleared());
  };
  return {
    ...auth,
    signOut,
    signingOut: logoutState.isLoading,
    logoutError: logoutState.error,
    restore: () => dispatch(restoreSession()),
  };
}

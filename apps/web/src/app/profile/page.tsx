import { ProfileScreen } from "@/features/auth/screens/profile-screen";
import { SessionGate } from "@/features/auth/components/session-gate";

export const metadata = { title: "Hồ sơ của tôi" };

export default function Page() {
  return (
    <SessionGate role="CUSTOMER">
      <ProfileScreen />
    </SessionGate>
  );
}

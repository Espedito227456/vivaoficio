import { AuthForm } from "@/components/auth/auth-form";
import { MobileShell } from "@/components/layout/mobile-shell";
import { getPageSession } from "@/lib/auth/page-session";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const { context, profile } = await getPageSession();
  return (
    <MobileShell
      context={context}
      hasProfessionalProfile={profile?.hasProfessionalProfile ?? false}
      isAuthenticated={Boolean(profile)}
    >
      <AuthForm mode="login" />
    </MobileShell>
  );
}

import { PasswordForm } from "@/app/redefinir-senha/password-form";

export default function ResetPasswordPage() {
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-12 sm:px-6">
      <p className="text-sm font-semibold text-accent">Segurança da conta</p>
      <h1 className="mt-2 text-3xl font-bold text-text">Escolha uma nova senha</h1>
      <p className="mt-3 text-muted">Use pelo menos oito caracteres. O link de recuperação é temporário.</p>
      <div className="mt-8"><PasswordForm /></div>
    </main>
  );
}

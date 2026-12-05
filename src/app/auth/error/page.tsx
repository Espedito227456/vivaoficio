import { ActionLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function AuthErrorPage() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl px-4 py-12 sm:px-6">
      <Card>
        <p className="text-sm font-semibold text-danger">Não foi possível validar o link</p>
        <h1 className="mt-2 text-2xl font-bold text-text">Solicite novas instruções</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          O link pode ter expirado ou sido aberto em outro navegador. Volte à recuperação de senha ou tente entrar novamente.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ActionLink href="/recuperar-senha">Recuperar senha</ActionLink>
          <ActionLink href="/entrar" variant="outline">Entrar</ActionLink>
        </div>
      </Card>
    </main>
  );
}

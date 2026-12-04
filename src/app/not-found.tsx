import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-content flex-col items-center justify-center px-4 text-center">
      <p className="text-sm font-semibold text-accent">Página não encontrada</p>
      <h1 className="mt-2 text-3xl font-bold text-text">Este caminho não está disponível.</h1>
      <p className="mt-3 max-w-lg text-sm leading-6 text-muted">Confira o endereço ou volte para a página inicial da demonstração.</p>
      <Link className="mt-6 inline-flex min-h-11 items-center rounded-md bg-accent px-4 font-semibold text-on-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus" href="/">Ir para o início</Link>
    </main>
  );
}

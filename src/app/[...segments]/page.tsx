import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ScreenView } from "@/components/screens/screen-view";
import { getScreen, getStaticScreenParams } from "@/lib/screens";

interface RouteProps {
  params: Promise<{ segments: string[] }>;
}

export function generateStaticParams() {
  return getStaticScreenParams();
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { segments } = await params;
  const screen = getScreen(`/${segments.join("/")}`);
  return screen ? { title: screen.title, description: screen.description } : {};
}

export default async function MarketplacePage({ params }: RouteProps) {
  const { segments } = await params;
  const screen = getScreen(`/${segments.join("/")}`);
  if (!screen) notFound();

  return <ScreenView screen={screen} />;
}

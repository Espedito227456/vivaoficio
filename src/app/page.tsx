import { ScreenView } from "@/components/screens/screen-view";
import { getScreen } from "@/lib/screens";

export default function HomePage() {
  const screen = getScreen("/");
  if (!screen) throw new Error("The home route is missing from the screen registry.");
  return <ScreenView screen={screen} />;
}

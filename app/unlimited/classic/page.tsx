import type { Metadata } from "next";
import DiveGame from "../../components/DiveGame";

export const metadata: Metadata = { title: "Krillion · unlimited" };

export default function Unlimited() {
  return <DiveGame mode="unlimited" />;
}

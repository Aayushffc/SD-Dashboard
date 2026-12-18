import { redirect } from "next/navigation";

export default function RoadmapRedirectPage() {
  redirect("/modules?tab=roadmap");
}

import { redirect } from "next/navigation";

export default async function GitHubPage({
  searchParams,
}: {
  searchParams: Promise<{ github?: string; github_error?: string }>;
}) {
  const params = await searchParams;
  const qs = new URLSearchParams();
  if (params.github) qs.set("github", params.github);
  if (params.github_error) qs.set("github_error", params.github_error);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  redirect(`/projects${suffix}`);
}

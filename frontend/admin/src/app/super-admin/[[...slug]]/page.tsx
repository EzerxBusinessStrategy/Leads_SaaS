import { notFound, redirect } from "next/navigation";
import { sections } from "../../../features/platform/data";
import { PlatformConsole } from "../../../features/platform/platform-console";

export default async function SuperAdminPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  const current = slug[0];
  if (current === "incidents") redirect("/super-admin/health");
  if (
    current &&
    current !== "dashboard" &&
    current !== "analytics" &&
    current !== "account" &&
    !Object.prototype.hasOwnProperty.call(sections, current)
  ) {
    notFound();
  }
  return <PlatformConsole slug={slug} />;
}

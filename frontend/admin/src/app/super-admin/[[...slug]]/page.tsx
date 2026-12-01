import { notFound } from "next/navigation";
import { sections } from "../../../features/platform/data";
import { PlatformConsole } from "../../../features/platform/platform-console";

export default async function SuperAdminPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  const current = slug[0];
  if (
    current &&
    current !== "dashboard" &&
    current !== "analytics" &&
    !Object.prototype.hasOwnProperty.call(sections, current)
  ) {
    notFound();
  }
  return <PlatformConsole slug={slug} />;
}

import { RaiseComplaintPage } from "../../../features/complaints/RaiseComplaintPage";

export default async function RaiseComplaintRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <RaiseComplaintPage slug={slug} />;
}

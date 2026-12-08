import { CreatorView } from "./CreatorView";

export const dynamic = "force-dynamic";

export default async function CreatorPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  return <CreatorView creatorId={c || "creator-1"} />;
}

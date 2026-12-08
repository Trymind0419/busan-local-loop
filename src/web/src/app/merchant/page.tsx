import { MerchantView } from "./MerchantView";

export const dynamic = "force-dynamic";

export default async function MerchantPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  return <MerchantView merchantId={m || "merchant-a"} />;
}

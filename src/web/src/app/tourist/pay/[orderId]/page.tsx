import { PayView } from "./PayView";

export const dynamic = "force-dynamic";

export default async function PayPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return <PayView orderId={orderId} />;
}

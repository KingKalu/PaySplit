"use client";

import { useParams } from "next/navigation";
import { WalletDetailPage } from "../../../src/modules/destinations/components/wallet-detail-page";

export default function WalletDetailsRoute() {
  const { walletId } = useParams<{ walletId: string }>();

  return <WalletDetailPage walletId={walletId} />;
}

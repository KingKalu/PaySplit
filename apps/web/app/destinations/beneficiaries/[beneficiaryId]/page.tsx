"use client";

import { useParams } from "next/navigation";
import { BeneficiaryDetailPage } from "../../../../src/modules/destinations/components/beneficiary-detail-page";

export default function BeneficiaryDetailsRoute() {
  const { beneficiaryId } = useParams<{ beneficiaryId: string }>();

  return <BeneficiaryDetailPage beneficiaryId={beneficiaryId} />;
}

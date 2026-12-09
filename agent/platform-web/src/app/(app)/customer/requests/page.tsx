"use client";
import { MyRequests } from "@/components/Requests";
import { PageTitle } from "@/components/ui";

export default function RequestsPage() {
  return (
    <>
      <PageTitle title="Requests to STEG" sub="Write to STEG about your home: a meter, a bill, a cut, a new installation. A STEG operator answers here; every request is in the audit trail." />
      <MyRequests />
    </>
  );
}

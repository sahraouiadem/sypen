"use client";
import Link from "next/link";
import { Async, Card, CardHead, Chip, PageTitle } from "@/components/ui";
import type { Home, Messages } from "@/lib/customer";
import { useGet } from "@/lib/hooks";
import { ago } from "@/lib/words";

export default function EquipmentPage() {
  const home = useGet<Home>("/v1/customer/home", { refetchMs: 20000 });
  const msgs = useGet<Messages>("/v1/customer/messages", { refetchMs: 20000 });
  // the service labels a case about the customer's own equipment as audience "customer" (cause family: asset)
  const issues = (msgs.data?.messages ?? []).filter((m) => m.audience === "customer" && m.status === "open");
  return (
    <>
      <PageTitle title="My equipment" sub="Your solar panels, your battery and your meter, and any issue the AI found on them." />
      <Async q={home} what="your equipment">{(h) => {
        const flag = issues.length > 0;
        const cards = [
          { name: "Solar panels", present: h.equipment.has_pv, detail: "on the roof", issue: flag },
          { name: "Battery", present: h.equipment.has_battery, detail: "in the house", issue: flag },
          { name: "Smart meter", present: true, detail: h.missing.main ? `no power reading: ${h.missing.main}` : "reporting", issue: false },
        ];
        return (
          <div className="grid grid-cols-3 gap-4">
            {cards.map((c) => (
              <Card key={c.name} className="p-5">
                <p className="text-[15px] font-semibold">{c.name}</p>
                <p className="mt-1 text-[13.5px] text-muted">{c.present ? c.detail : "Not installed at your home"}</p>
                <p className="mt-3">{c.present ? (c.issue ? <Chip tone="warn">see the message below</Chip> : <Chip tone="ok">No issue found</Chip>) : <Chip>none</Chip>}</p>
              </Card>
            ))}
          </div>
        );
      }}</Async>
      <Card className="mt-5">
        <CardHead title="Issues on your equipment" note="Only you and STEG see these" />
        <Async q={msgs} what="your equipment issues">{() => issues.length ? (
          <ul>{issues.map((i) => (
            <li key={i.id}><Link href={`/customer/message/?id=${encodeURIComponent(i.id)}`} className="flex items-start justify-between gap-4 border-b border-l-[3px] border-b-line border-l-warn-bar px-5 py-3.5 last:border-b-0 hover:bg-brand-soft/40">
              <span><b className="block text-[14.5px]">{i.title}</b><span className="mt-0.5 block text-[13.5px] text-muted">{i.what_happened}</span></span>
              <span className="num shrink-0 text-[12px] text-muted">{ago(i.at) || "just now"}</span></Link></li>
          ))}</ul>
        ) : <p className="p-5 text-[13.5px] text-muted">No issue found on your equipment.</p>}</Async>
      </Card>
    </>
  );
}

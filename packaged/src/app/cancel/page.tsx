import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { REFUND_COPY } from "@/lib/config";

export default function CancelPage() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-2xl space-y-4 px-5 py-16">
        <h1 className="font-headline text-4xl font-bold text-primary">Checkout canceled</h1>
        <p className="text-base leading-7 text-[#4b5674]">
          No payment was taken. You can return to the paste form, preview the comments again, and check out when you are ready.
        </p>
        <Link href="/" className="inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white">
          Back to ClientReview
        </Link>
        <p className="text-xs leading-5 text-[#5b6785]">{REFUND_COPY}</p>
      </main>
    </div>
  );
}

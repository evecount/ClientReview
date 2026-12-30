"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { REFUND_COPY } from "@/lib/config";

type Theme = { name: string; severity: string; summary: string };
type Action = { item: string; priority: string; ownerRole: string };
type Reply = { subject: string; body: string };
type Report = { title: string; overview: string; themes: Theme[]; actions: Action[]; draftReplies: Reply[] };

type FulfillResult = {
  orderId: string;
  status: string;
  downloadToken?: string;
  report?: Report;
  error?: string;
  retryable?: boolean;
};

export default function SuccessPage() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [result, setResult] = useState<FulfillResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);

  async function fulfill(id: string, retry = false) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(retry ? "/api/retry" : "/api/fulfill", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId: id }),
      });
      const data = (await response.json()) as FulfillResult & { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not verify payment.");
      setResult(data);
      if (data.status === "generating") {
        window.setTimeout(() => fulfill(id), 1500);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify payment.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("session_id");
    setSessionId(id);
    if (!id) {
      setError("Missing checkout session.");
      setBusy(false);
      return;
    }
    void fulfill(id);
  }, []);

  const token = result?.downloadToken;
  const orderId = result?.orderId;

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl space-y-6 px-5 py-10">
        <h1 className="font-headline text-4xl font-bold text-primary">Your action report</h1>
        {busy ? <p className="text-sm text-[#4b5674]">Verifying payment and preparing the report...</p> : null}
        {error ? (
          <div className="space-y-3 rounded-xl bg-white px-4 py-3">
            <p className="text-sm text-red-700">{error}</p>
            <Link href="/" className="inline-flex text-sm font-semibold text-primary">
              Back to ClientReview
            </Link>
          </div>
        ) : null}

        {result?.status === "failed" || result?.retryable ? (
          <div className="rounded-2xl border border-[#d5d9ea] bg-white p-5">
            <p className="text-sm leading-6 text-[#4b5674]">
              {result.error || "Payment succeeded, but the report could not be generated."}
            </p>
            <button
              type="button"
              disabled={!sessionId || busy}
              onClick={() => sessionId && fulfill(sessionId, true)}
              className="mt-4 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white"
            >
              Retry generation
            </button>
          </div>
        ) : null}

        {result?.status === "delivered" && result.report && token && orderId ? (
          <div className="space-y-5 rounded-2xl border border-[#d5d9ea] bg-white p-6 shadow-sm">
            <div>
              <h2 className="font-headline text-2xl font-bold text-primary">{result.report.title}</h2>
              <p className="mt-2 text-sm leading-6 text-[#4b5674]">{result.report.overview}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a
                className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white"
                href={`/api/download?orderId=${orderId}&token=${encodeURIComponent(token)}&format=pdf`}
              >
                Download PDF
              </a>
              <a
                className="rounded-full border border-primary px-5 py-2.5 text-sm font-semibold text-primary"
                href={`/api/download?orderId=${orderId}&token=${encodeURIComponent(token)}&format=md`}
              >
                Download Markdown
              </a>
            </div>
            <div className="space-y-3">
              {result.report.themes.map((theme) => (
                <div key={theme.name} className="rounded-xl bg-canvas px-4 py-3">
                  <p className="text-sm font-semibold text-primary">
                    {theme.name} · {theme.severity}
                  </p>
                  <p className="mt-1 text-sm leading-6 text-[#4b5674]">{theme.summary}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <p className="text-xs leading-5 text-[#5b6785]">{REFUND_COPY}</p>
      </main>
    </div>
  );
}

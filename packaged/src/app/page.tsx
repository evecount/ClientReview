"use client";

import { FormEvent, useMemo, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { CONFIDENTIALITY_REMINDER, REFUND_COPY } from "@/lib/config";

type Preview = {
  commentCount: number;
  characterCount: number;
  questionCount: number;
  averageCommentLength: number;
  detectedSources: string[];
  keyTerms: string[];
  structure: { bullets: number; numbered: number; emailLike: number; chatLike: number };
  comments: string[];
};

const SAMPLE = `From: client@examplecorp.com
Subject: Homepage revision notes

The hero headline feels generic. Can we make the offer clearer in the first screen?

Please tighten the services section. There are too many cards and the pricing is hard to find.

On the mobile layout, the contact button is hidden until I scroll. That needs to change before launch.

Could you also send a shorter version of the about copy? The current draft is too long for the page.`;

export default function HomePage() {
  const [feedback, setFeedback] = useState("");
  const [projectContext, setProjectContext] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"preview" | "checkout" | null>(null);

  const canPreview = useMemo(() => feedback.trim().length >= 24, [feedback]);

  async function onPreview(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setCheckoutError(null);
    setBusy("preview");
    try {
      const response = await fetch("/api/preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ feedback, projectContext }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Preview failed.");
      setPreview(data.preview);
      setOrderId(data.orderId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed.");
    } finally {
      setBusy(null);
    }
  }

  async function onCheckout() {
    if (!orderId) return;
    setCheckoutError(null);
    setBusy("checkout");
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Checkout failed.");
      window.location.href = data.url;
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : "Checkout failed.");
      setBusy(null);
    }
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto grid max-w-5xl gap-8 px-5 py-10 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Agency action report</p>
            <h1 className="font-headline text-4xl font-bold leading-tight text-primary md:text-5xl">
              Turn messy client comments into a ready-to-send action report.
            </h1>
            <p className="max-w-2xl text-base leading-7 text-[#4b5674]">
              Paste email threads, Slack or WhatsApp dumps, and call notes. See a free structure preview first.
              After a single US$7 payment, ClientReview writes grouped themes, priorities, an owner checklist,
              and polite draft replies.
            </p>
          </div>

          <form onSubmit={onPreview} className="space-y-4 rounded-2xl border border-[#d5d9ea] bg-white p-5 shadow-sm">
            <div className="rounded-xl border border-[#f0d7a8] bg-[#fff8ea] px-4 py-3 text-sm leading-6 text-[#6a4b16]">
              {CONFIDENTIALITY_REMINDER}
            </div>

            <label className="block space-y-2">
              <span className="text-sm font-semibold">Client feedback</span>
              <textarea
                value={feedback}
                onChange={(event) => setFeedback(event.target.value)}
                rows={12}
                maxLength={20000}
                placeholder="Paste the comments here..."
                className="w-full rounded-xl border border-[#d5d9ea] bg-[#fbfcff] px-3 py-3 text-sm leading-6 outline-none ring-primary/30 focus:ring-2"
              />
            </label>

            <label className="block space-y-2">
              <span className="text-sm font-semibold">Project context <span className="font-normal text-[#5b6785]">(optional)</span></span>
              <textarea
                value={projectContext}
                onChange={(event) => setProjectContext(event.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="Website redesign for a regional clinic, round 2 of homepage revisions..."
                className="w-full rounded-xl border border-[#d5d9ea] bg-[#fbfcff] px-3 py-3 text-sm leading-6 outline-none ring-primary/30 focus:ring-2"
              />
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={!canPreview || busy !== null}
                className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy === "preview" ? "Building preview..." : "Preview structure for free"}
              </button>
              <button
                type="button"
                onClick={() => setFeedback(SAMPLE)}
                className="rounded-full border border-[#d5d9ea] px-4 py-2.5 text-sm font-semibold text-primary"
              >
                Load sample comments
              </button>
            </div>
            {error ? <p className="text-sm text-red-700">{error}</p> : null}
          </form>
        </section>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-[#d5d9ea] bg-white p-5 shadow-sm">
            <h2 className="font-headline text-xl font-bold text-primary">Free preview</h2>
            <p className="mt-2 text-sm leading-6 text-[#4b5674]">
              Unpaid visitors get comment counts, detected sources, and key terms. No AI call runs until payment is verified.
            </p>
            {preview ? (
              <div className="mt-4 space-y-4">
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-canvas p-3">
                    <dt className="text-xs text-[#5b6785]">Comments</dt>
                    <dd className="font-headline text-2xl font-bold text-primary">{preview.commentCount}</dd>
                  </div>
                  <div className="rounded-xl bg-canvas p-3">
                    <dt className="text-xs text-[#5b6785]">Questions</dt>
                    <dd className="font-headline text-2xl font-bold text-primary">{preview.questionCount}</dd>
                  </div>
                </dl>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#5b6785]">Detected sources</p>
                  <p className="mt-1 text-sm">{preview.detectedSources.join(", ")}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#5b6785]">Key terms</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {preview.keyTerms.map((term) => (
                      <span key={term} className="rounded-full bg-[#e8f5fd] px-2.5 py-1 text-xs font-medium text-primary">
                        {term}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#5b6785]">Structure preview</p>
                  <ul className="mt-2 space-y-2 text-sm leading-6 text-[#4b5674]">
                    {preview.comments.map((comment) => (
                      <li key={comment} className="rounded-lg border border-[#e4e7f2] px-3 py-2">
                        {comment}
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={onCheckout}
                  disabled={busy !== null}
                  className="w-full rounded-full bg-primary px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {busy === "checkout" ? "Opening checkout..." : "Pay US$7 and generate the report"}
                </button>
                {checkoutError ? <p className="text-sm text-red-700">{checkoutError}</p> : null}
              </div>
            ) : (
              <p className="mt-4 rounded-xl bg-canvas px-4 py-6 text-sm text-[#5b6785]">
                Paste feedback and preview it to unlock checkout.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-[#d5d9ea] bg-white p-5 text-sm leading-6 text-[#4b5674] shadow-sm">
            <h2 className="font-headline text-lg font-bold text-primary">What the paid report includes</h2>
            <ul className="mt-3 list-disc space-y-1 pl-5">
              <li>Grouped themes with High / Medium / Low severity</li>
              <li>Action checklist with suggested owner roles</li>
              <li>Polite draft client replies</li>
              <li>PDF and Markdown downloads</li>
            </ul>
            <p className="mt-4 text-xs leading-5 text-[#5b6785]">{REFUND_COPY}</p>
          </div>
        </aside>
      </main>
    </div>
  );
}

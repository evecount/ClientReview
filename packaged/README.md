# ClientReview packaged app

Sell-once ClientReview: paste messy client feedback, preview structure for free, pay US$7, and download an agency-ready action report.

This folder is self-contained. The original Firebase prototype on `main` is unchanged.

## Run locally

```bash
cd packaged
npm install
npm test
npm run dev
```

The app listens on [http://127.0.0.1:43123](http://127.0.0.1:43123).

## Environment

| Name | Purpose |
| --- | --- |
| `STRIPE_SECRET_KEY` | Live or test Stripe secret used to create and verify Checkout Sessions |
| `STRIPE_PRICE_ID` | Defaults to `price_1UsHKuJX7P4FcFtYNiOuDmev` (US$7 one-time) |
| `STRIPE_WEBHOOK_SECRET` | Optional. Enables signed webhook fulfillment and refund revocation |
| `GEMINI_API_KEY` | Preferred key. Calls Gemini `gemini-2.5-flash` after payment |
| `AI_API_KEY` | Fallback OpenAI-compatible key if `GEMINI_API_KEY` is unset |
| `AI_BASE_URL` | Optional override. Gemini default is `https://generativelanguage.googleapis.com/v1beta/openai` |
| `AI_MODEL` | Optional override. Gemini default is `gemini-2.5-flash` |
| `DOWNLOAD_TOKEN_SECRET` | Optional. Generated and stored by the app when unset |
| `APP_BASE_URL` | Optional. When unset, success and cancel URLs use the incoming request host |
| `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` | Used first when set |
| `DATABASE_URL` | Postgres, including the published Grok Build database |
| `RESEND_API_KEY` | Optional delivery email |
| `RESEND_WEBHOOK_SECRET` | Optional Resend HMAC verification |

Storage order: Turso, then Postgres, then local SQLite.

## Payment and delivery

1. Preview is deterministic and never calls the AI provider.
2. Checkout uses server-side price selection, `mode: payment`, and `orderId` metadata only.
3. `/success?session_id=...` verifies `payment_status === paid`, `amount_total === 700`, and `currency === usd`, then generates the report once.
4. If generation fails after payment, retry does not charge again.
5. Webhooks, refunds, and Resend email stay active when those secrets are set.

Digital downloads are non-refundable once delivered, except in cases of technical error or duplicate charge—email gwen@evecount.com and we'll make it right.

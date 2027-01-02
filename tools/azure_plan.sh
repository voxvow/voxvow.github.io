#!/usr/bin/env bash
# Prints the exact Azure provisioning plan and free-tier guardrails. RUNS NOTHING.
# Azure sign-in and resource creation are human-only.
# Usage: bash tools/azure_plan.sh
set -uo pipefail
cd "$(dirname "$0")/.."
cat <<'PLAN'
=== Azure architecture (Rs 0 target) ===
GitHub Pages (host, unchanged)
  -> Entra External ID  : real customer accounts, OIDC PKCE, free <= 50,000 MAU
  -> Azure Functions    : booking API, Consumption free grant (1M exec + 400k GB-s / month)
  -> Cosmos DB          : shared calendar, FREE TIER 1000 RU/s + 25 GB for the account lifetime

WHY NOT Static Web Apps Free for auth: custom OIDC (needed for Entra External ID / CIAM)
is Standard-plan only. Our Function validates the Entra token itself, so Free is fine
for hosting later, but sign-in must stay client-side PKCE.

HONEST COST CAVEAT: a standalone Function App needs a Storage account, billed a few
cents/month. SWA "managed" Functions avoids that bill if you migrate hosting later.
Free tiers carry no SLA.

=== Guardrails BEFORE you create anything ===
1. Cost Management -> Budgets: create a budget with an alert at your currency 1.
2. Keep the subscription spending limit ON. Do not upgrade to pay-as-you-go.
3. Cosmos DB: enable FREE TIER at creation (cannot be added later). ONE free account
   per subscription. Choose provisioned 400 RU/s so the free 1000 RU/s covers it.
4. Functions: Consumption plan (NOT Flex, NOT Premium/Dedicated).
5. Never put the Cosmos key in the repo or the browser. It lives ONLY in Function
   app settings.

=== Human steps, in order ===
A. Entra admin center -> External ID -> create a CUSTOMER tenant.
B. App registrations -> New -> platform "Single-page application"
   redirect URIs: https://voxvow.github.io/account/  and your local creator URL /account/
C. External Identities -> User flows -> "Sign up and sign in" (email + password),
   enable self-service password reset.
D. Paste authority + clientId into packages/voxvow-shell/auth-config.mjs, enabled:true.
   Then Register/Sign in appear on the site. No fake auth ever.
E. Cosmos DB (NoSQL) -> enable free tier -> database "voxvow", container "bookings",
   partition key /date. Unique key on /idempotencyKey.
F. Function App (Node 22, Consumption) -> app settings:
   COSMOS_ENDPOINT, COSMOS_KEY, COSMOS_DB=voxvow, COSMOS_CONTAINER=bookings,
   ENTRA_AUD=<clientId>, ENTRA_ISS=<authority>/v2.0
   CORS: allow https://voxvow.github.io only.
G. Tell me when E and F exist. I then ship the HTTP wiring (function.json + index.js,
   v3 model, zero npm dependencies) and we smoke-test against your real endpoint.

=== What is already shipped and tested locally ===
api/shared/booking-core.mjs  - duration-aware conflict rules, advance-window rules,
                               Cosmos request signer, Entra claim validation
api/tests/booking-core.test.mjs - 14 tests, no Azure account needed
PLAN
if command -v az >/dev/null 2>&1; then
  echo "az CLI present: $(az version --query '"azure-cli"' -o tsv 2>/dev/null || echo unknown)"
else
  echo "az CLI not installed. Install it yourself if you prefer CLI over the portal."
fi

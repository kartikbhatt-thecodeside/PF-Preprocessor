---
description: React 19, TypeScript, Vite build conventions, and UI/API synchronization rules
globs: ["frontend/src/**/*.{ts,tsx}", "frontend/package.json", "frontend/vite.config.ts"]
---

# React Frontend & Build Conventions

1. **Modular Phase 2 Architecture (`frontend/src/modules/`):**
   - Landing `/` is `HubPage.tsx` (selector for **Direct Debit Update**, **PF with Challan**, and **Master Update**).
   - Keep each workflow isolated inside its own folder under `frontend/src/modules/` (`direct-debit/`, `pf-challan/`, `master-update/`), sharing only truly cross-module primitives (`Layout`, `ModuleBreadcrumb`, `AuditPanel`, `api/client.ts`).

2. **TypeScript Parity (`frontend/src/types/index.ts`):**
   - Keep TypeScript interfaces (`SessionSummary`, `MatchResult`, `AuditReport`, `SystemSettingsInfo`) strictly in sync with Pydantic models in `backend/models/schemas.py`.

3. **Review Totals & Live State Consistency:**
   - The Review screen **Totals** card (`SummaryCards.tsx`) displays **PF Wage**, **ESI Wage**, and **Gross** totals computed over confirmed exportable matches (`confirmed && match_status !== 'UNMATCHED'`) and updates live as users edit cells or toggle confirmation in `ReviewGrid.tsx`.
   - Format INR values with `toLocaleString('en-IN', { maximumFractionDigits: 2 })` and `tabular-nums` so amounts stay readable and match exported figures.

4. **Export & Audit UX (`client.ts`, `ProcessPage.tsx`, `AuditPanel.tsx`):**
   - Parse `Content-Disposition` for the original base filename, `X-Audit-Status` (`AI_VERIFIED` / `DETERMINISTIC_ONLY`), and `X-Ai-Audit-Warning` so AI fallback warnings always show as clear toasts instead of silently failing.
   - When `GET /api/export/{sessionId}` returns HTTP `422`, automatically run/open the Audit Panel so the user sees exact blocking compliance issues.

5. **Build Verification:**
   - Run `npm run build` (`tsc -b && vite build`) inside `frontend/` after any frontend edit so FastAPI and GitHub `.exe` builds serve up-to-date assets.

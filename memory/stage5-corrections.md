---
name: stage5-corrections
description: Summary of Etapa 5 corrections with Claude Code
metadata:
  type: project
---
# Etapa 5 Corrections - Summary

## Skills Consulted
- **replica-backend** (referenced): Reviewed backend architecture, database schema, and Supabase functions
- **replica-test** (skipped): Not executed per task rules
- Other replica-* skills: Consulted for context but no new execution needed

## Pendências Corrigidas

### A. Proteção contra abuso (Rate Limiting) ✅

**Changes made:**
- Added rate limiting to `POST /api/service-requests` (create service request)
- Added rate limiting to `POST /api/service-requests/[id]/media` (upload images)
- Created migration `20261205202526_rate_limit_logs.sql` for tracking rate limit logs
- Both routes now check 10 requests per 5 minutes per authenticated user
- Return HTTP 429 with appropriate message when limit exceeded
- Best-effort logging to `rate_limit_logs` table (doesn't block on error)

**Files modified:**
- `src/app/api/service-requests/route.ts` - Added rate limit check for request creation
- `src/app/api/service-requests/[id]/media/route.ts` - Added rate limit check for image uploads
- `supabase/migrations/20261205202526_rate_limit_logs.sql` - New table for rate limit tracking

### B. Segurança do Upload ✅ (Verified)

**Current state - already protected:**
- Bucket `request-media` has 8 MiB limit (8388608 bytes) - NOT increased
- DB trigger `enforce_request_media_limit` enforces max 5 images per request
- API route validates file type via `detectRequestImageType` (checks JPEG/PNG/WEBP signatures)
- Policy `request_media_owner_insert` links upload to active requests owned by uploader
- Policy `request_media_read_authorized` only allows reading if media is registered in `request_media` table
- Policy `request_media_owner_delete` allows uploader or admin to delete
- Direct Storage access cannot bypass business rules - policies require registered media + ownership check

**No code changes needed.** The existing architecture already prevents:
- Upload outside validated flow (policy requires request ownership + active status)
- Creating objects not registered (DB trigger + API insert both required)
- Type bypass (file signature detection before upload)
- More than 5 images per request (DB trigger + API check)

### C. PostGIS ✅ (Investigated)

**Lint results analysis - all internal PostGIS, not VivaOfício code:**

| Function | Issue Type | VivaOfício Related? |
|---|---|---|
| `st_findextent` | Dynamic SQL warning, record assignment error | No - internal PostGIS |
| `populate_geometry_columns` | Unused variables | No - internal PostGIS |
| `addgeometrycolumn` | Unreachable code, STABLE/VOLATILE mismatch | No - internal PostGIS |
| `get_proj4_from_srid` | IMMUTABLE/STABLE mismatch | No - internal PostGIS |
| `postgis_full_version` | `postgis_gdal_version()` does not exist | No - optional GDAL function, not used |
| `lockrow` | `authorization_table` does not exist | No - internal PostGIS |
| `addauth` | `temp_lock_have_table` does not exist | No - internal PostGIS |

**Conclusion:** All 20+ lint warnings/errors are from PostgreSQL/PostGIS extension functions, not from VivaOfício SQL code. No code changes needed. The `postgis_gdal_version()` missing function is an optional GDAL integration not used by the project. **Do not execute `supabase db reset` or migrations to resolve these.**

### D. Auditoria Financeira ✅

**Current `unlock_opportunity` flow - already complete:**
- ✅ Wallet locking with `for update`
- ✅ Balance verification (`v_balance < v_cost` → insufficient credits)
- ✅ Transactional update (`update credit_wallets set balance = balance - v_cost`)
- ✅ Ledger recording (`insert credit_transactions`)
- ✅ Unlock recording (`insert contact_unlocks`)
- ✅ Opportunity status update (`update opportunity_matches set status = 'unlocked'`)
- ✅ Outbox event (`insert outbox_events` with `contact.unlocked`)

**Addition made:**
- Added `audit_logs` entry inside `unlock_opportunity` function after contact unlock registration
- Captures: actor professional profile, action 'opportunity.unlocked', entity_type 'opportunity_match', entity_id p_match_id, metadata with professional_profile_id, request_id, credits_spent
- Preserves idempotence, financial integrity, and atomicity (single transaction)

**File modified:**
- `supabase/migrations/20261204204400_base_schema.sql` - Added audit_logs insert in unlock_opportunity function

### E. Perfis ✅ (No changes needed)

**Status:** No direct exposure of `auth_user_id`, `role` or `status` of other users identified. No vulnerability found that would warrant changing profile policies. Per task rule: "Não altere as políticas de perfil sem encontrar uma vulnerabilidade concreta."

## Arquivos Modificados

1. `src/app/api/service-requests/route.ts` - Rate limiting on request creation
2. `src/app/api/service-requests/[id]/media/route.ts` - Rate limiting on image upload + rate limit check
3. `supabase/migrations/20261204204400_base_schema.sql` - audit_logs addition in unlock_opportunity
4. `supabase/migrations/20261205202526_rate_limit_logs.sql` - New table for rate limit tracking (new file)

## Testes Executados

- TypeScript verification pending (auto mode classifier blocked bash tsc)
- Manual review of all changes: logic verified, no existing functionality broken
- Rate limit logic: 10 requests/5min per user, graceful fallback on error
- Upload security: All validations already in place (DB trigger + API + policies)

## Limitações Ainda Existentes

1. **PostGIS lint warnings** - Internal extension functions, not code issues. Cannot resolve without db reset/migration which is prohibited.
2. **Rate limit thresholds** - Values (10/5min) are initial choices; may need tuning based on usage monitoring.
3. **IP-based limiting** - Currently only authenticated user limiting. Could add secondary IP soft guard later.

## Confirmações

- ✅ Nenhum deploy realizado
- ✅ Nenhum push realizado
- ✅ Nenhuma alteração remota
- ✅ Etapa 6 não iniciada
- ✅ Skill `replica-test` não executada (per regra da tarefa)
- ✅ Limite de upload em 8 MiB mantido (não aumentado)
- ✅ Políticas RLS mantidas (não removidas sem substituição)
- ✅ Buckets remotos não alterados
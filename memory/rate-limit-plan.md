---
name: rate-limit-plan
description: Rate limiting plan for request creation and image upload routes
metadata:
  type: project
---

Rate limiting implementation plan for VivaOfício Etapa 5 corrections.

## Pending Issues

### A. Proteção contra abuso (prioridade alta)

**Routes needing rate limiting:**
- `POST /api/service-requests` - creating new service requests
- `POST /api/service-requests/[id]/media` - uploading images

**Current state:** No rate limiting on these routes. The auth config has rate limits for sign-in/sign-up (30/5min) and token refresh (150/5min), but these application-specific routes are unprotected.

**Solution approach (free, compatible with existing architecture):**

1. **Server-side rate limiting in the API routes** using a simple approach:
   - Track requests per `auth_user_id` in a `rate_limit_logs` table
   - Or use Supabase's built-in edge function rate limiting
   - Limit to reasonable thresholds (e.g., 10 requests per 5 minutes per user, 3 uploads per 5 minutes per user)

2. **HTTP response when limit exceeded:**
   - Status 429 (Too Many Requests)
   - JSON body with error message and retry info

3. **Per-IP fallback:** When authenticated user rate limit is near, add secondary IP-based limiting as soft guard (not blocking, just tracking).

**Implementation pattern:** Add a `check_rate_limit` helper that queries a `rate_limit_logs` table, inserting a new record on each request and checking the count within the window.

**Tables needed:** `rate_limit_logs` (id, profile_id, ip_address, endpoint, created_at) - or use existing outbox/audit patterns.

## Issue B - Upload Security

**Current state:**
- Bucket `request-media` has 8 MiB limit (8388608 bytes) - NOT to be increased
- DB trigger `enforce_request_media_limit` enforces max 5 images per request
- API route validates file type via `detectRequestImageType` (checks JPEG/PNG/WEBP signatures)
- Policy `request_media_owner_insert` links upload to active requests owned by uploader
- Policy `request_media_read_authorized` only allows reading if media is registered in `request_media` table
- Policy `request_media_owner_delete` allows uploader or admin to delete

**Verification needed:**
- Confirm direct Storage API access can't create objects not registered in `request_media` table
- The `request_media_owner_insert` policy requires `uploader_profile_id = (select public.current_profile_id())` AND `exists (select 1 from service_requests request where request.id::text = split_part(name, '/', 2) and request.customer_profile_id = (select public.current_profile_id()))`
- This means: even if someone knows the path, they can't upload without being the request owner
- File type is validated before upload via `detectRequestImageType`

**Issue C - PostGIS**

**Lint results analysis:**
- `st_findextent`: Dynamic SQL warning + record assignment error - internal PostGIS function
- `populate_geometry_columns`: Unused variables - internal PostGIS function
- `addgeometrycolumn`: Unreachable code, STABLE/VOLATILE mismatch - internal PostGIS function
- `get_proj4_from_srid`: IMMUTABLE/STABLE mismatch - internal PostGIS function
- `postgis_full_version`: `postgis_gdal_version()` does not exist - optional GDAL function, not used by VivaOfício
- `lockrow`: `authorization_table` does not exist - internal PostGIS function
- `addauth`: `temp_lock_have_table` does not exist - internal PostGIS function

**Conclusion:** All warnings/errors are from internal PostGIS extension functions, NOT from VivaOfício code. No code changes needed. These are known PostGIS behaviors when running `db lint` against the local extension version. The `postgis_gdal_version()` missing function is an optional GDAL integration not used by the project.

## Issue D - Financial Audit

**Current `unlock_opportunity` flow:**
- ✅ Wallet locking with `for update`
- ✅ Balance verification (`v_balance < v_cost` → insufficient credits)
- ✅ Transactional update (`update credit_wallets set balance = balance - v_cost`)
- ✅ Ledger recording (`insert credit_transactions`)
- ✅ Unlock recording (`insert contact_unlocks`)
- ✅ Opportunity status update (`update opportunity_matches set status = 'unlocked'`)
- ✅ Outbox event (`insert outbox_events` with `contact.unlocked`)

**Missing:** Explicit `audit_logs` entry for the unlock action.

**Proposal:** Add an `audit_logs` record inside `unlock_opportunity` after the contact unlock is registered, capturing:
- actor: the professional profile who unlocked
- action: 'opportunity.unlocked'
- entity_type: 'opportunity_match'
- entity_id: p_match_id
- metadata: professional_profile_id, request_id, credits_spent

This preserves idempotence (the audit_logs row is inserted once per unlock attempt, idempotency is handled by the transaction), financial integrity (still within the same transaction), and atomicity (single transaction).

---
*Plan created for Etapa 5 corrections. See memory index for related entries.*
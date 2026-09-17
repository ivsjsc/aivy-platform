# Aivy API deployment

Production API uses a dedicated least-privilege Supabase Postgres role over the shared session pooler. Schema migrations remain versioned under `supabase/migrations`; application startup only verifies database connectivity and never performs DDL.

The API service uses the same repository and exposes `/health` for readiness checks. The repository root Dockerfile is the portable production image definition used by container-hosting fallbacks such as Render.

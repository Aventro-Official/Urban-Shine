# Urban-Shine local-first migration

## Data protection
Lovable Cloud exports are stored outside the public repository in the local migration bundle. Do not commit CSV/JSON exports: they contain customer, invoice and business information.

## Local data bundle
Unzip `Urban-Shine-Local-Migration.zip` beside the repository or copy its `data/exports` and `data/seed` folders into the repository root. These paths are ignored by Git.

## Supabase baseline
`supabase/migration.sql` is the consolidated schema baseline for a future, fresh Supabase project. It intentionally contains no customer/invoice seed rows and creates no permissive RLS policies. Do not apply it on top of the historical migrations under `supabase/migrations`.

## Current conversion status
This commit establishes the consolidated schema and protects local exports from being committed. The application data/auth/storage refactor must be completed and locally tested before treating the app as Supabase-free. Historical migration files are retained as requested.


## Local-first runtime status

The browser application now routes the existing Supabase-style data calls to a local IndexedDB adapter at `src/integrations/local/client.ts`. No hosted Supabase endpoint is contacted by those calls. Existing screens can continue using the compatibility import while their data is stored in the browser profile on that device.

- Local data is browser/device-specific; it does not automatically sync between devices or browsers.
- Uploaded images and payment proofs are stored locally in the browser.
- Use the local backup helpers in `src/lib/localBackup.ts` to export/import application table data as JSON.
- Existing Lovable Cloud/Supabase records are NOT automatically copied. Import a verified export before relying on the local instance.
- The demo local administrator login is configured in `src/integrations/local/client.ts` and displayed on the Login page. Browser-only authentication is suitable for a demo or trusted local workstation, not public multi-user hosting.
- The Supabase SQL baseline is retained only for a future migration and is not used by the current runtime.

The runtime uses browser IndexedDB and local browser storage. Supabase and Lovable runtime dependencies have been removed. Verify all workflows and complete a production build before treating the migration as finished.

# Urban-Shine local-first migration

## Data protection
Lovable Cloud exports are stored outside the public repository in the local migration bundle. Do not commit CSV/JSON exports: they contain customer, invoice and business information.

## Local data bundle
Unzip `Urban-Shine-Local-Migration.zip` beside the repository or copy its `data/exports` and `data/seed` folders into the repository root. These paths are ignored by Git.

## Supabase baseline
`supabase/migration.sql` is the consolidated schema baseline for a future, fresh Supabase project. It intentionally contains no customer/invoice seed rows and creates no permissive RLS policies. Do not apply it on top of the historical migrations under `supabase/migrations`.

## Current conversion status
This commit establishes the consolidated schema and protects local exports from being committed. The application data/auth/storage refactor must be completed and locally tested before treating the app as Supabase-free. Historical migration files are retained as requested.

# Proposal

## Why

The app currently has no authentication — anyone who opens the URL sees and edits the same collection. Adding user accounts lets each collector manage their own Pokédex TCG collection privately, with guaranteed isolation between accounts.

## What Changes

- New **Login** and **Register** screens (email + password via Supabase Auth).
- Display name (username) collected at registration and stored in Supabase.
- All app routes gated behind authentication — unauthenticated visitors are redirected to `/login`.
- `cards` table gains a `user_id` column; Row-Level Security (RLS) restricts every user to their own rows.
- `card-images` Storage bucket paths scoped to `{user_id}/...` so uploaded images are user-isolated.
- Logout button added to the gallery header.

## Capabilities

### New Capabilities

- `user-auth`: Authentication lifecycle — sign-up, sign-in, sign-out, session persistence, and route protection.
- `user-data-isolation`: Per-user data ownership enforced at the database and storage layer via RLS so no account can access another's cards or images.

### Modified Capabilities

_(none — no existing spec-level behavior changes; this is a new surface)_

## Impact

- **Database**: `cards` table schema change — add `user_id uuid references auth.users` + RLS policies. Existing rows (if any) become orphaned and must be migrated or deleted.
- **Storage**: `card-images` upload paths change from a flat name to `{user_id}/{filename}`. Existing uploads (if any) become inaccessible.
- **React**: New pages `LoginPage`, `RegisterPage`; new `AuthGuard` wrapper in `App.jsx`; `supabase.auth` calls throughout.
- **Dependencies**: No new packages — `@supabase/supabase-js` already includes auth.

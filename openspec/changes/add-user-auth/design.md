# Design

## Context

The app uses Supabase (PostgreSQL + Storage) with a React + Vite frontend. `@supabase/supabase-js` is already installed — its `supabase.auth` API covers the full auth lifecycle with no additional packages. The `cards` table currently has no `user_id` column and no RLS; it is accessible to any anonymous client. The `card-images` Storage bucket uses flat filenames.

See `proposal.md — Why` for motivation.

## Goals / Non-Goals

**Goals:**
- Email + password authentication via Supabase Auth.
- Display name stored in `auth.users.raw_user_meta_data`.
- RLS on `cards` table: each user sees and writes only their own rows.
- Storage path scoping: images stored under `{user_id}/{filename}` in `card-images`.
- Route protection: redirect to `/login` when no session exists.
- Logout accessible from the gallery header.

**Non-Goals:**
- OAuth / social login (GitHub, Google, etc.).
- Email verification or password-reset flow.
- Account settings or display-name editing post-registration.
- Admin or multi-role access control.

## Decisions

### 1. Supabase Auth (built-in) over a custom auth layer

Supabase Auth provides email+password sign-up/sign-in, session persistence via `localStorage`, and automatic JWT injection into every Supabase query — the anonymous key already works. No new package, no token management code. The alternative (a custom JWT + users table) adds significant complexity for no gain in a single-developer personal tool.

### 2. Display name in `raw_user_meta_data` over a separate `profiles` table

Storing `{ display_name }` in `auth.users.raw_user_meta_data` at sign-up (`supabase.auth.signUp({ data: { display_name } })`) avoids a secondary table and a JOIN on every load. The tradeoff is that `raw_user_meta_data` is not queryable by other users, but this app never needs to — the name is only shown to the signed-in user themselves.

### 3. RLS using `auth.uid()` on `cards`

Add a `user_id uuid references auth.users not null default auth.uid()` column, then:
- `SELECT` policy: `user_id = auth.uid()`
- `INSERT` policy: `auth.uid() is not null` (the default fills `user_id` automatically)
- `UPDATE` / `DELETE` policies: `user_id = auth.uid()`

This is enforced at the database level — no application-layer filtering needed. Existing rows (from pre-auth development) have no `user_id`; they should be deleted before or during migration since there is no authenticated owner to assign them to.

### 4. Storage path `{user_id}/{filename}` for `card-images`

Prepending the user's UUID to the upload path gives natural namespace isolation. RLS on the Storage bucket uses `(storage.foldername(name))[1] = auth.uid()::text` to enforce that a user can only upload/read their own folder. The placeholder bucket (`placeholder-cards`) remains public read-only and unchanged.

### 5. React auth state via `supabase.auth.onAuthStateChange`

A top-level `AuthProvider` context in `App.jsx` subscribes to `onAuthStateChange` and exposes `{ session, loading }`. An `AuthGuard` component wraps protected routes: while loading it renders nothing (or a spinner); when no session it redirects to `/login`; otherwise it renders the outlet. This keeps auth logic out of individual pages.

## Risks / Trade-offs

- **Existing development data becomes orphaned** → Migration step must `DELETE FROM cards` (or the user manually clears the table) before adding the `NOT NULL user_id` column. Document this clearly in tasks.
- **Storage RLS on `card-images` is new policy** → Existing flat-path uploads (without user prefix) will become inaccessible. Same migration moment: clear the bucket or accept those uploads are lost.
- **Session loading flicker** → While `onAuthStateChange` fires its first event, the app doesn't know the auth state. The `AuthGuard` must suppress rendering (not redirect) until `loading` is false to avoid a momentary redirect to `/login` for users who are already signed in.

## Migration Plan

1. Clear existing `cards` rows and `card-images` bucket objects (dev data, no production users yet).
2. Apply SQL migration: add `user_id` column, enable RLS, add four policies.
3. Apply Storage policy for `card-images` bucket.
4. Deploy new frontend (auth pages + guard).
5. Rollback: disable RLS, drop `user_id` column, revert frontend — straightforward since no real user data exists yet.

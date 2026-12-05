# Tasks

## 1. Database Migration

- [x] 1.1 In the Supabase SQL Editor, delete all existing rows: `DELETE FROM cards;` — verify the table is empty; then clear all objects from the `card-images` bucket (Storage → card-images → delete all) to avoid orphaned flat-path uploads
- [x] 1.2 Apply SQL migration to add `user_id` column, enable RLS, and add SELECT / INSERT / UPDATE / DELETE policies on `cards` (see design.md §3); verify that the column appears in the Supabase Table Editor with `NOT NULL` and a `default auth.uid()`
- [x] 1.3 Apply Storage RLS policy on `card-images` bucket so users can only access their own folder (`(storage.foldername(name))[1] = auth.uid()::text`); verify by checking the bucket's policies in the Supabase dashboard

## 2. Auth State Context

- [x] 2.1 Create `src/contexts/AuthContext.jsx` that calls `supabase.auth.getSession()` on mount and subscribes to `supabase.auth.onAuthStateChange`; export `{ session, loading }` via a `useAuth` hook; verify the hook returns a session object after a manual sign-in in the browser console
- [x] 2.2 Wrap `<App>` with `<AuthProvider>` in `src/main.jsx`; verify the app still renders without errors

## 3. Auth Pages

- [x] 3.1 Create `src/pages/LoginPage.jsx` with email + password fields and a "Sign in" submit button; call `supabase.auth.signInWithPassword`; on success navigate to `/`; on error display the error message below the form; verify the page renders at `/login`
- [x] 3.2 Create `src/pages/RegisterPage.jsx` with display-name, email, and password fields and a "Create account" submit button; call `supabase.auth.signUp({ email, password, options: { data: { display_name } } })`; on success navigate to `/`; on error display the error; verify happy-path registration creates a user in the Supabase Auth dashboard and redirects to the gallery
- [x] 3.3 Add a link "Don't have an account? Register" on the login page and "Already have an account? Sign in" on the register page; verify both links navigate correctly

## 4. Route Protection

- [x] 4.1 Create `src/components/AuthGuard.jsx` that reads `{ session, loading }` from `useAuth`; while loading renders `null`; when no session redirects to `/login`; otherwise renders `<Outlet />`; verify an unauthenticated browser visit to `/` redirects to `/login`
- [x] 4.2 Update `src/App.jsx` to add routes for `/login` and `/register`, and wrap `/` and `/pokemon/:id` inside `<AuthGuard>`; verify authenticated users can still access `/` and `/pokemon/:id` without redirection

## 5. Sign-out & User Display

- [x] 5.1 Add a "Sair" (sign-out) button to the gallery header in `src/pages/GalleryPage.jsx`; call `supabase.auth.signOut()` on click and navigate to `/login`; verify clicking the button ends the session
- [x] 5.2 Display the signed-in user's display name next to the sign-out button (read from `session.user.user_metadata.display_name`); verify the name shown matches the one entered at registration

## 6. Card Upload Path Migration

- [x] 6.1 Update the image upload logic in `src/components/CardForm.jsx` to prefix the filename with `{user_id}/` (e.g., `${session.user.id}/${filename}`); verify an uploaded card image is stored under the user-id folder in the `card-images` bucket
- [x] 6.2 Update `CARD_IMAGE_URL` usage or the stored `image_url` path so existing image display still works with the new prefixed paths; verify that after registering a card, its image is shown correctly on the gallery and detail pages

## 7. Integration Verification

- [x] 7.1 Full flow: register two separate accounts → register a card on each → sign out and sign in as the other → verify the gallery shows only that account's cards and no cards from the first account
- [x] 7.2 Verify session persistence: sign in → refresh the page → confirm the gallery loads without redirecting to `/login`

## Workflow follow-up

- Archive the change after all integration checks pass.

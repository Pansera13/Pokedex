# user-auth Specification

## Purpose
Manages user identity — sign-up, sign-in, sign-out, and session persistence — so each collector has a private account with their own display name.

## Requirements

### Requirement: User can register an account
The system SHALL allow a new visitor to create an account by providing a display name, email address, and password.

#### Scenario: Successful registration
- **WHEN** a visitor submits valid name, email, and password on the registration screen
- **THEN** the system creates the account, signs the user in, and redirects to the gallery

#### Scenario: Duplicate email rejected
- **WHEN** a visitor submits an email that already has an account
- **THEN** the system displays an error message and the visitor stays on the registration screen

#### Scenario: Invalid input rejected
- **WHEN** a visitor submits a registration form with a missing required field or an invalid email format
- **THEN** the system displays a validation error and does not attempt to create the account

### Requirement: User can sign in
The system SHALL allow a registered user to sign in with their email and password.

#### Scenario: Successful sign-in
- **WHEN** a registered user submits their correct email and password on the login screen
- **THEN** the system authenticates the session and redirects to the gallery

#### Scenario: Wrong credentials rejected
- **WHEN** a user submits an incorrect email or password
- **THEN** the system displays an error message and the user stays on the login screen

### Requirement: Session persists across page refreshes
The system SHALL restore an authenticated session automatically when the user revisits the app without signing out.

#### Scenario: Returning authenticated user
- **WHEN** an authenticated user refreshes the page or reopens the app
- **THEN** the system restores their session and shows the gallery without requiring sign-in again

### Requirement: User can sign out
The system SHALL provide a sign-out action available from any authenticated screen.

#### Scenario: Sign-out clears session
- **WHEN** a signed-in user triggers sign-out
- **THEN** the system ends the session and redirects to the login screen

### Requirement: Unauthenticated users are redirected to login
The system SHALL redirect any unauthenticated visitor who navigates to a protected route to the login screen.

#### Scenario: Direct URL access while unauthenticated
- **WHEN** an unauthenticated visitor navigates to `/` or `/pokemon/:id`
- **THEN** the system redirects them to `/login`

#### Scenario: Authenticated user can access protected routes
- **WHEN** an authenticated user navigates to `/` or `/pokemon/:id`
- **THEN** the system renders the requested page normally

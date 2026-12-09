# user-data-isolation Specification

## Purpose
Guarantees that each user's card collection is completely private — no account can read, modify, or even detect the existence of another account's data.

## Requirements

### Requirement: Card data is scoped to the owning user
The system SHALL ensure each card row is owned by exactly one user and only that user can read or write it.

#### Scenario: User sees only their own cards
- **WHEN** an authenticated user loads the gallery or a Pokemon detail page
- **THEN** the system returns only cards that belong to that user

#### Scenario: Cross-account read is impossible
- **WHEN** any client queries the cards table
- **THEN** the database returns no rows belonging to a different user, regardless of filters or query parameters

### Requirement: Card ownership is set at creation
The system SHALL automatically assign the authenticated user's identity as the owner when a card is inserted.

#### Scenario: New card is owned by the creator
- **WHEN** an authenticated user registers a new card
- **THEN** the card is stored with the user's id as its owner, without any client-side input for the owner field

### Requirement: Card images are scoped to the owning user
The system SHALL store each user's card images under a path prefix unique to that user so images from different accounts do not collide or become cross-accessible.

#### Scenario: Uploaded image path is user-scoped
- **WHEN** a user uploads a card image
- **THEN** the image is stored under a path that includes the user's unique identifier

#### Scenario: Images from other users are not accessible
- **WHEN** a user attempts to access a storage path belonging to another user
- **THEN** the storage layer denies the request

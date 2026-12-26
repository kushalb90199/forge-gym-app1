# FORGE Gym Management OS — Security Spec (Phase 0)

## 1. Data Invariants
1. Every document in `users/{uid}` has `uid == request.auth.uid` on creation and immutable `uid`, `email` (for self-updates), and `createdAt`.
2. New self-registered users ALWAYS receive `role: "client"`. Only the verified owner email (`kushalb90199@gmail.com` with `email_verified == true`) can bootstrap as `owner`.
3. Only `owner` or `admin` can change another user's `role`, and only an `owner` (or verified owner email) can assign the `owner` role.
4. `photoDataUrl` is strictly constrained to `<= 120000` characters and must match `^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$` (or empty string to clear).
5. `members/{memberId}` is readable/listable ONLY by `owner`/`admin`/`manager`, the assigned `coach` (`trainerUid == uid` or `trainer == currentUserTrainerName()`), or the linked `client` (`clientUid == uid`).
6. Clients can NEVER read, list, update, or delete another client's member record or invoice.
7. Coaches can update ONLY `visits`, `progress`, `goal`, and `updatedAt` on their own assigned clients.
8. `invoices/{invoiceId}` is readable/listable ONLY by `owner`/`admin`/`manager` or the linked `client` (`clientUid == uid`). Only `owner`/`admin`/`manager` can create or update invoices; managers cannot modify an already `Paid` invoice.
9. All timestamps (`createdAt`, `updatedAt`, `seededAt`) must match `request.time`.
10. Document IDs match `^[a-zA-Z0-9_\-]+$` (max 128 chars).

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Self-Role Escalation on Signup**: Client creates `/users/{uid}` with `{ role: "owner" }` (unverified email) -> DENIED.
2. **Self-Role Escalation on Update**: Client updates `/users/{uid}` with `{ role: "admin" }` -> DENIED.
3. **Spoofed Owner Email**: Unverified account with email `kushalb90199@gmail.com` (`email_verified: false`) creates `/users/{uid}` with `{ role: "owner" }` -> DENIED.
4. **Shadow Ghost Field**: User updates `/users/{uid}` adding `{ isVerified: true }` -> DENIED.
5. **Cross-Client Member Read**: Client A calls `get('/members/clientB_uid')` or unfiltered `list('/members')` -> DENIED.
6. **Cross-Client Invoice Read**: Client A calls `get('/invoices/INV-8841')` or unfiltered `list('/invoices')` -> DENIED.
7. **Oversized/XSS Avatar Upload**: User sets `photoDataUrl: "javascript:alert(1)"` or a 1MB string -> DENIED.
8. **Coach Tampering With Plan/Status**: Coach updates assigned member with `{ plan: "Elite", status: "Active" }` -> DENIED.
9. **Coach Reading Unassigned Member**: Coach queries a member assigned to another coach -> DENIED.
10. **Manager Mutating Paid Invoice**: Manager updates `INV-8841` (`status: "Paid"`) to `Pending` -> DENIED.
11. **Client Timestamp Forgery**: Client creates `/members/{uid}` with client-supplied `createdAt` not equal to `request.time` -> DENIED.
12. **ID Poisoning**: Creating `/members/` with a 1500-char or symbol-filled document ID -> DENIED.

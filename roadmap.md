# SplitSmart

- [x] Persistent group, membership, invitation, expense and settlement model with protected access.
- [x] Accurate split allocation and backend debt simplification with tests.
- [x] Registration, sign-in, recovery, profiles and preferences.
- [x] Premium dashboard, groups, expenses, balances, analytics and activity.
- [x] Private receipt uploads and live refresh.
- [x] Verify financial rules, protected data and desktop/mobile journeys.

## Verification limits

- Email confirmation/recovery delivery and provider popups were not exercised with personal accounts. Email confirmation stays enabled.
- Invitations use private links that the group owner sends; automatic invitation email delivery is not included.
- Ledger reads page through bounded batches and explicitly stop rather than display incomplete totals past 20,000 rows per collection.

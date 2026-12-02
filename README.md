# POLARIS — Standalone Ice Depth Demo

A standalone browser demo for POLARIS ice-depth checks. POLARIS is the ice measurement app; **The Operations App** is a separate facility operations product.

## Run locally

Open `index.html` in a modern browser. Choose an asset, rink, and 17-, 29-, or 37-point depth count, then select **Start** to open the rink map. Select a point to enter a depth reading; saving advances to the next unchecked point. Draft readings are kept separately by location, rink, and depth count in this browser. Once every selected point has a reading, select **Submit and save as PDF** and save the print preview as a PDF.

## Prototype notes

- The rink artwork and point locations are visual approximations based on the screenshots.
- The sign-in panel connects to the Operations App Supabase project and is shown separately from the public ice-depth demo. Submitted readings require an authenticated account; each account can access only its own submitted checks.
- Drafts stay in this browser until submitted. **Reset** clears the active rink's local draft.
- Supabase email confirmation may be required when creating an account; confirm the email, then return and sign in.
- The unit is currently shown as inches to match the visible example; confirm the facility's required unit and precision before using this for real measurements.

## Public entry points

- POLARIS: https://polaris.nprestonsmith.com
- The Operations App: https://operations.nprestonsmith.com

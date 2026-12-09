# Link Vault V4 — Admin Dashboard Implementation Plan

Status: approved blueprint; implementation begins on `v4/admin-dashboard-foundation`.
Target: admin dashboard only. The public collection must remain unchanged until a phase explicitly requires a compatible rating-rendering update.

## Product decisions (locked)

### Navigation
- Workspace: Overview, Link Management, Add Link, Archive, History, Analytics.
- System: Appearance, Settings.
- Collapsible desktop sidebar (expanded by default), remembered preference, icon rail when collapsed, mobile drawer.
- Persistent top bar with section context, inline search, command palette, public-site shortcut, real notifications only, and account/session controls.
- Dark and light themes are both first-class designs.

### Overview
- Balanced composition: total links, published links, archived links, average rating; recent audit activity; top-performing links and click activity.
- Never fabricate growth rates, health states, or system status. Show status only when backed by a real check.

### Link management
- List, Grid, and Compact views; persist the selected view.
- Shared search across title, description, and URL.
- Filters for all six rarity tiers, publication state, archive state, featured state, and recently updated.
- Sort by title, rating, creation date, and last update.
- Careful bulk operations: feature/unfeature, archive, rating change, and publish/unpublish. Always show the exact selection and a review step before applying. Destructive operations require a separate confirmation.
- Permanent deletion is not an ordinary bulk action.

### Add/Edit workspace
- Dedicated split workspace, not a modal or route.
- Left: link details and publishing controls.
- Right: live public card and detail previews, with a Card/Detail mode switch.
- Preview must use the actual public rendering components/styles, including rarity treatment.
- Save Draft, Publish, Cancel, unsaved-change protection, and optional duplicate-as-starting-point.

### Rarity
1. Common — restrained, muted, little/no special motion.
2. Rare — blue metallic.
3. Epic — purple energy.
4. Legendary — gold, distinct animation.
5. Mythic — prismatic/rainbow, materially more elaborate than Legendary.
6. Secret — exclusive red/black, strongest visual treatment.
- Secret is owner-assigned only. Public display may show it, but public visitors cannot assign ratings.
- Public-facing selector remains capped at five if one is ever added; current rating is owner-assigned.
- Reduced motion and low-end Chromebook performance are requirements, not optional polish.

### Archive, History, Analytics
- Archive: inspect retired links, restore, edit before restore, and permanently purge with explicit confirmation.
- History: searchable, filterable, read-only audit timeline with before/after details only where recorded.
- Analytics: advanced date ranges, presets (7/30/90 days/all time/custom), trends, period comparisons, individual link performance, popular/least-clicked links, rarity distribution, and CSV export.
- Analytics remain aggregate daily counts only. No IPs, user identifiers, visitor profiles, or user-agent collection.

### Appearance and Settings
- Appearance controls admin-only theme, accent, density, sidebar state, motion, and reduced-motion preferences.
- Settings contains real account/session, preference, public-site, and version information; avoid filler controls.
- Admin appearance must not unexpectedly change public-site appearance.

### Security, reliability, accessibility
- Preserve current Supabase authentication, RLS, and public read-only access.
- Never ship a service-role key to the browser.
- Prevent duplicate submissions; preserve entered data after failed saves.
- Handle expired sessions and permission failures clearly.
- Confirm destructive actions; provide loading, empty, success, and error states.
- Keyboard access, visible focus, contrast, responsive mobile layout, and reduced motion.

## Existing implementation audit (main branch)

- The project is a static HTML/CSS/vanilla-JavaScript site; no bundler or framework is present.
- Admin entry point: `admin/index.html`; logic: `admin/admin.js`; styling: `admin/admin.css`.
- The current admin is a single page containing login, link form, link list, latest 50 history entries, a basic 30-day analytics summary, and a delete confirmation dialog.
- Supabase JS v2 is loaded from a CDN. The browser uses the publishable/anon key from `supabase-config.js`; preserve this pattern and existing RLS.
- Public rendering and rating display live in root `index.html`, `script.js`, and `style.css`.
- Existing public archive reads `link_archive`; active-link deletion fires a database trigger that snapshots a subset of fields into that table.
- Existing audit history records added/edited/deleted link rows and stores old/new row JSON.
- Existing analytics stores daily aggregate click counts keyed by link and date.
- Existing `link_checks` table is unused by the current UI and must not be repurposed as fake system health.

## Database compatibility findings and required safeguards

1. **Do not rerun the baseline migration.** It is a fresh-project baseline and includes history/analytics objects already represented by later incremental migrations.
2. The current `links.rating` and `link_archive.rating` constraints both restrict values to 1–5. A Secret tier requires a new additive migration that safely replaces both constraints with 1–6 checks. Existing values remain valid.
3. The current archive trigger stores only title, description, URL, icon, rating, and creation time. It does not preserve featured state, sort order, publication state, or the full original row. Add a nullable full-row JSON snapshot for future archive entries; legacy archive records can only be restored from the fields that were actually captured.
4. The current archive table is publicly readable and has no admin restore/purge workflow. Add narrowly scoped admin-only write permissions/policies for restore metadata and permanent purge; do not grant broad public writes.
5. The current history action constraint allows only `added`, `edited`, and `deleted`. If the UI needs explicit archive/restore/purge event types, extend the constraint and write those events deliberately. Do not label a deletion as a restore or pretend historical details exist.
6. Current public JavaScript checks ratings only in the 1–5 range in card, detail, and archive renderers. Secret support must update all three consistently and keep accessible labels accurate.
7. Current admin analytics fetches only the latest 1,000 daily rows for a fixed 30-day period. Advanced analytics must use reliable pagination or a server-side, RLS-safe aggregate query; it must not silently truncate data.
8. Existing history is limited to the latest 50 rows in the current UI. V4 should paginate or load incrementally instead of assuming 50 is the full audit log.
9. Existing archive entries cannot be retroactively enriched with missing fields. The UI must handle legacy rows honestly and safely.
10. Preserve aggregate analytics privacy. Any future SQL RPC must enforce admin access through existing RLS/authorization and must not expose visitor-level information.

## Implementation sequence

### Phase 0 — Foundation and safety
- Work only on a feature branch and preview deployments.
- Preserve the current public site and production deployment.
- Add this implementation specification to the repository.
- Establish reusable admin shell, design tokens, navigation state, responsive sidebar, top bar, theme preference handling, and accessible interaction primitives.
- Keep current authentication and Supabase client setup working.

### Phase 1 — Dashboard shell and Overview
- Introduce the V4 shell and responsive navigation.
- Build Overview from real link, history, and analytics data.
- Add truthful loading/error/empty states.
- Retain an accessible route to all existing admin operations during the transition.

### Phase 2 — Link Management and Add/Edit
- Implement List/Grid/Compact views, search, filters, sorting, and careful bulk review.
- Implement the split Add/Edit workspace and actual live card/detail preview.
- Keep CRUD behavior compatible with existing RLS.

### Phase 3 — Database migration and rarity system
- Prepare a separate additive migration for six-star support and archive snapshot/restore/purge semantics.
- Inspect the SQL carefully before asking the owner to run it.
- Update admin and public rarity rendering together in a backward-compatible release.
- Test existing 1–5 ratings and null ratings remain unchanged.

### Phase 4 — Archive and History
- Implement restore and permanent purge with explicit confirmation.
- Preserve auditability and distinguish archive, restore, and purge events.
- Add searchable/paginated history.

### Phase 5 — Advanced Analytics
- Add date presets/custom range, comparisons, trends, rankings, rarity distribution, and CSV export.
- Ensure complete data retrieval (pagination or verified aggregate query).
- Validate empty datasets and timezone/date-boundary behavior.

### Phase 6 — Appearance, Settings, and hardening
- Finish admin-only theme and preference controls.
- Complete session/error handling, accessibility, responsive, reduced-motion, and performance checks.
- Run regression checks for login, CRUD, public collection, archive, history, analytics, and mobile layout.

## Release rules

- Every phase is a reviewable pull request with a staging preview.
- Do not merge or deploy production without the owner's explicit approval.
- Do not ask the owner to run SQL until the migration is ready, reviewed, and its effects are explained.
- Never test destructive behavior against real collection data; use temporary test records and clean them up safely.
- No community/chat systems, ambient-effects PR #11, paid services, or new external dependencies are in scope.

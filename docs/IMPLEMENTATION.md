# Acceptance evidence

Production is the dedicated apex-personal-os/apex-workspace GitHub Pages site. Supabase project bebuhtgqvilpxtelamyj is in Apex Systems, where the APEX account was verified as an organization Owner. The personal address belongs only in privileged project configuration.

| Area | Implemented | Remaining verification and work |
| --- | --- | --- |
| Authentication | Google sign-in, restricted signup, singleton owner binding, row policies, hash deep links | Replay and cross-device session tests under production conditions |
| Spaces and Projects | Canonical record editing, linked detail views, status and conflict controls | Space visual identity, reorder, archive management and full desktop/mobile regression |
| Tasks | List and board, context and date filters, quantity progress, validated prerequisites and shared editor | Quick completion, recurrence and attachments |
| Calendar | Date-scoped rows, agenda, timeline view, separate deadline markers, interval, transition and scheduled dependency conflicts | Hour grid, drag rescheduling, actual work sessions and Google Calendar sync |
| Momentum | Protected append-only ledger, on-time completion, negative adjustments, range graph and signed event filters | Background deadline/delay worker and unresolved scoring policy review |
| Importance | Deterministic ordering with reasons, ordinary Space priority and a dated exam override | Synced preferences, configurable urgency weighting and dependency impact |
| Acknowledgements | Server-validated one-hour window, confirmed/declined/snoozed states, old responses ignored after schedule change | Background alerts, escalation, and delivery suppression tests |
| Business and Knowledge | Category and project filters, editable records, draft copy, text export and follow-up creation | Structured master copy, contact relationships, draft versions, rich editing, attachments and history |
| Settings | Theme, device motion preference, transition buffer, workspace export | Synced preferences, theme customization, dashboard layouts, operational integrations settings and restoration |
| Sync | Owner-checked backend with periodic and focus-driven refresh | Concurrent editing and second-device verification |
| Email | Apps Script poller, transactional queue, narrow worker transport, HTML renderer and in-app preview | Edge Function provisioning, sender authorization, monitoring/settings, real delivery and alert testing |
| Push | Device subscription, Edge Function test path, service worker | VAPID provisioning, event dispatch worker and actual device verification |
| Recovery | Git checkpoints and Pages CI | Supabase restore rehearsal and complete acceptance handover |

`npm test` covers exact completion, incremental delay, interval math, IST boundaries, Momentum range balances, acknowledgement timing and email link safety. The acknowledgement migration passed local owner-isolation tests with two identities. A rolled-back production transaction verified confirmation leaves the task active and repeated completion records exactly one Momentum unit. Quantity and prerequisite constraints passed local migration tests.

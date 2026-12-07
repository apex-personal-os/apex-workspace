# Deployment

Use only the `apex-personal-os/apex-workspace` repository and its project Pages path. Use no custom domain or DNS changes. Leave the original repository and existing Supabase data recoverable.

## Checkpoints

The GitHub integration must be installed in `apex-personal-os` for the new repository. Use the Git Database API to upload the tested git snapshot as blobs, build a tree over the existing remote tree, create a commit parented by the verified branch head, and advance the branch with a non-forced update. Re-read the head after publishing. Stop on a non-fast-forward update and reconcile histories before retrying. Check workflow-write authority separately if GitHub rejects the workflow file. Local Git CLI pushes require a reachable authenticated Git transport.

## GitHub Actions

Select GitHub Actions as the Pages source on the new repository. Build with repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Set `APEX_ENABLE_PAGES=true` at production rollout. Verify Actions, Pages HTTPS, hash deep links and the app's service-worker scope at the resulting URL.

## Supabase

Use only the owner-designated Supabase project `uxdwobsyacutuuzcbfsi`. Production builds refuse to connect to a different Supabase URL. Apply additive migrations to a staging database, test CRUD with the permitted Google account and denial for a second user and anonymous access, then apply the same migrations to production. Configure the Google OAuth provider and allowlist the exact Pages URL including its trailing slash. Use the same Google client in the Google console and Supabase. Sign in once with the intended personal account to create the auth identity, then set `apex_workspace_private.workspace_account.user_id` to the verified UID through privileged project administration. Future workspace requests are protected by the row policies. Disable unused authentication providers and enforce the approved Google identity at the auth layer as well before launch.

## Recovery

GitHub retains source snapshots. Restore code by deploying a reviewed earlier commit through the dedicated repository. Supabase backups and any restore need separate verification and explicit authorization before destructive replacement.

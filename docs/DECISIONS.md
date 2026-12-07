# Scoring and importance decisions

APEX uses the normalized task base. The deployed completion trigger awards exactly one unit for an eligible completion. The sample curves in the master prompt describe possible cumulative shapes.

The following policy bundle is proposed for approval before activating the corresponding production automation.

| Decision | Proposed behavior | Example |
| --- | --- | --- |
| Fractional delay | Accrue continuously at 0.05 units per hour with decimal storage | Six hours and 30 minutes is −0.325 |
| Late completion | Keep the original deadline event, stop delay, then post one separate completion unit | 80% at deadline and completion six hours later yields −0.20 −0.30 +1 = +0.50 |
| Partial updates after deadline | Preserve the deadline snapshot. Later partial edits do not adjust the original event | Moving from 80% to 90% leaves −0.20 visible |
| Deadline edits and reopens | Preserve posted entries. A deadline change before posting replaces the future schedule. Reopening the same instance gives no additional completion reward | Correct a historical error through a separate adjustment |
| Pause and cancellation | Suspend future evaluation while paused and retain history. Cancellation posts no new base. Resume overdue tasks through a separately confirmed scheduling action | Cancelling after a missed deadline preserves its posted event |
| Ownership of scoring | Keep cumulative Project scores additive, with no weighting, compounding, attendance reward or separate academic scale | Three complete tasks add three units |
| Importance | Keep reasoned ordering visible. Exact weights remain optional until calibrated | An explicitly selected Exam Space outranks the ordinary preferred Space during the configured date range |
| Escalation | Notify once when due and once when overdue according to channel preference. Confirmed commitments suppress repeat acknowledgement | An 11:00 meeting requests a confirmation at 10:00 |

# Test report: full office day (TCP-38 / TCP-39)

**Date:** 10 December 2026
**Where:** locally: backend http://localhost:5000, frontend http://localhost:5173, Supabase test project
**How:** in a real browser (Microsoft Edge, driven by Playwright), logged in as each test user (password `Test1234!`). Every step below was clicked through the real pages, the same way a person would. The browser console was watched for errors on every page.
**Branch:** `feature/final-polish`

## Results

| # | Who | Step | Result |
|---|---|---|---|
| 1 | Maya (staff) | Log in | Pass |
| 2 | Maya | Check in on Attendance: time and badge shown (20:30, Late) | Pass |
| 3 | Maya | Open the Programs chat and send a message | Pass |
| 4 | Karim (head) | Sees Maya's message appear live, without refreshing | Pass |
| 5 | Maya | Upload a small PDF in the chat: the file card appears | Pass |
| 6 | Maya | Start a video call from the chat: opens `https://meet.jit.si/staffhub-…` in a new tab | Pass |
| 7 | Maya | Open the Programs folder and upload a file: it appears in the list | Pass |
| 8 | Maya | Submit a complaint to HR: "Request sent · REQ-0109", shown in My requests | Pass |
| 9 | Maya | Submit an anonymous suggestion to the Director: tracking number and secret code shown once, "Copy both" works, NOT listed in My requests | Pass |
| 10 | Maya (logged out) | Track it on /track (link from the login page): wrong code gives "No request found with this number and code.", the right code shows the subject, status and progress | Pass |
| 11 | Maya | Send a leave request (11–12 Jan 2027) to "My head of department": no anonymous option for leave | Pass |
| 12 | Karim | Posts an announcement | Pass |
| 13 | Maya | Sees the new announcement in the banner on the Chats page | Pass |
| 14 | Karim | Attendance → Team shows Programs people only (3 people, no department filter) | Pass |
| 15 | Karim | Opens Maya's leave request in the Inbox and presses Approve: status becomes Approved | Pass |
| 16 | Rana (HR) | Inbox shows Maya's complaint "From Maya S." | Pass |
| 17 | Rana | Replies and sets "In progress" | Pass |
| 18 | Maya | Sees Rana's reply and the "In progress" step on the progress bar | Pass |
| 19 | Rana | Exports December 2026 to Excel: `attendance-2026-12.xlsx` downloads and opens (Attendance and Summary sheets) | Pass |
| 20 | Director | Sees the anonymous suggestion as "Anonymous" in the Inbox and in the detail | Pass |
| 21 | Maya | Files page while the server is unreachable: friendly error with "Try again", which works once the server is back | Pass |
| 22 | Guest | Login takes more than 5 seconds: "Waking up the server, this can take up to a minute…" appears, the Sign in button is disabled | Pass |
| 23 | Phone (390 px) | Chats, open chat, Files, folder, Attendance (mine and Team), Complaints (new, mine, inbox, detail), Track, Login: nothing is cut off, and no page scrolls sideways | Pass (after the fixes below) |
| 24 | All | Browser console: no errors or warnings from the app | Pass (see the note below) |

**Note on the console:** on /track, a WRONG code makes the browser log "Failed to load resource: 404". That is the browser reporting the server's "not found" answer, not an error in the app. Every other page had zero console messages.

The test first failed for Rana's steps (16–19) because the test script forgot to log her in. After fixing the script, they all passed. This was a mistake in the test, not in the app.

## Fixed in frontend

| Problem found | Fix |
|---|---|
| On phones, the **Send** button in a chat was cut off at the right edge | The message box can now shrink (`min-width: 0`), so Send is always fully visible |
| The role badge showed **"Hr"** instead of "HR" (CSS capitalised the first letter) | The sidebar uses readable role names: Staff, Head, HR, Director, Admin |
| The **"New message"** button wrapped onto two lines in the chat list | The two buttons stay on one line |
| Chat times used the computer's settings (e.g. "08:30 PM") while the rest of the app uses Beirut 24-hour time | Chat and announcement times are now Beirut time, 24-hour ("20:30") |
| The Files page wrote dates US style ("Dec 10, 2026") | Same style as the rest: "10 Dec 2026" |
| On phones, the **Team** table pushed the Status column off the screen | The Job title column is hidden on phones, and long names wrap |

## For Farah (backend)

No backend bugs were found in this test: every route answered as described.

Two small suggestions (not bugs):
1. `GET /api/requests/:id` could include `can_change_status: true/false`. The frontend currently decides who the receiver is from the list the request was opened from (`?from=inbox`). The database still checks every status change, so this is safe as it is.
2. `POST /api/requests/track` with a wrong code answers 404, so the browser always logs a "Failed to load resource" line in the console. That is fine as it is. Answering `200 { found: false }` instead would keep the console clean, if she prefers.

## Database (my side, not Farah's)

1. **Second check-out overwrites the first one.**
   - Route: `POST /api/attendance/check-out`, called twice on the same day.
   - Got: the second call replaced `check_out_at` (18:39:36 → 18:39:39).
   - Expected: keep the first check-out, or refuse the second one.
   - Where: the database function `record_check_out` (in `04_office.sql`), not the Express route.
   - Impact: low. The app hides the Check out button after checking out, so it only happens with two tabs open.
   - Fix: a later database file (`10_…sql`), because files 01–08 must not be edited.
2. **Sample check-in times in the old test data are wrong** (for example Karim 20:06 "on time" on 1 December). They come from `06_test_data.sql`. `09_reset_demo_data.sql` replaces them with realistic Beirut times before the demo.

## Test data created

This test added data to the shared test database:
- REQ-0109 (complaint), REQ-0110 (anonymous suggestion) and REQ-0111 (approved leave for 11–12 Jan 2027)
- Messages and a PDF in the Programs chat
- A file in the Programs folder
- An announcement from Karim
- Maya's check-in today

Running `database/09_reset_demo_data.sql` removes all of it except the files.

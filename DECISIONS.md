# Decisions

Choices the specification did not settle, and why. Change any of them by changing the code and this file together.

## Product

- **Name: Maktab.** Short, easy to say, and it means a school. Trademark and domain availability were not checked.
- **The plan was not held for approval.** The owner asked for the finished system in one go, so the plan is in `docs/PLAN.md` and its open questions are listed there.
- **One school per login.** A person who works at two schools needs two emails.
- **Sessions run April to March by default.** Each school can change the dates.
- **Dashboard layout belongs to the school,** not to each user.

## Money

- **A payment settles the chosen challan first, then the oldest unpaid one.** Anything left covers late fees and carried balances. A payment cannot exceed what the student owes, less payments awaiting approval.
- **The previous balance is shown on a challan but not billed again.** It is already in the ledger, so adding it would count it twice.
- **Adjustments and waivers apply to the student, not to a challan.** They never mark a challan as paid. To cancel a whole challan, void it.
- **Late fees are posted when someone runs them,** once per challan. There is no automatic schedule.
- **Fee changes start this month or later.** Past months are corrected with an adjustment.
- **One challan per student per month,** not counting voided ones. One-time charges are billed once per session.
- **Sibling discounts apply by admission order among active children,** and are off until the school turns them on. The highest tier that fits the child is used.
- **Marking as paid always asks for proof,** even for cash. It is the payment form with the balance filled in.
- **Reversals are dated today,** so a closed month's figures do not change.
- **Expense and salary totals come from the cashbook,** so reports always match it.
- **A payment method reference is required and unique for school fees, optional for expenses.**

## Challans and documents

- **One layout engine draws the screen, print and PDF versions,** so they cannot drift apart.
- **Two or three copies print side by side on landscape A4. One copy prints portrait.**
- **The first print is unmarked. Later ones say "Duplicate".**
- **PDFs use Helvetica.** Characters outside Latin-1 print as "?". Urdu needs an embedded font, which would also make the app larger.
- **Every challan uses the current layout,** issued ones too, so a school never hands out two looks. Fees, names and dates stay frozen, and wording the school wrote is kept. Void challans and pre-printed forms keep the old layout.
- **The due date of an unpaid challan can be moved** to today or later, by anyone who manages challans. The audit log keeps the old date. A late fee already charged stays, because it is a separate entry in the ledger. The same change can be made for a class, the whole month or the rows chosen in the list; paid challans and drafts are skipped.
- **A salary slip is its salary record.** It can be adjusted until any of it is paid, and it lists the payments made against it. Its number is the staff ID and the month. It takes its logo, colour and labels from the salary voucher template. Slips for a future month are refused.
- **A challan has three type sizes** (10, 7.5 and 6.5 pt), one row height and one box style. When there is a lot to print, everything shrinks together.
- **Payment details on a challan are always current,** even on issued ones, because a parent must never pay to an old QR code. Fees, names and dates stay frozen. A void challan keeps what it had.
- **An uploaded QR code is read before it is saved.** A picture without a readable code is refused, and a phone screenshot is cropped to the code. Maktab cannot tell whose account it belongs to, so scan it once.
- **There are two ways to pay, cash and online,** and one QR code, because any banking app can scan it. Bank transfer, JazzCash, Easypaisa and Other are archived in schools that had them, so past payments still show how they were made.
- **Pre-printed forms do not print payment details,** because their boxes are fixed.
- **Printing is limited to 60 challans at a time** to stay within Workers' limits.

## Access

- **Teachers are limited to viewing students in their own class** whatever boxes are ticked, because the specification says they never see money.
- **Only owners and accountants approve or reverse.** The person who recorded a payment cannot approve it.
- **The owner role cannot be reduced,** so a school cannot lock itself out.
- **Sign-in allows 10 attempts a minute per internet address.** Offices often share one address, so a lower limit would block real staff.
- **CNIC numbers are encrypted (AES-GCM).** A keyed hash allows exact matching without decrypting.
- **Passwords use PBKDF2,** which Workers runs natively.
- **A record from another school shows "Record not found",** the same as one that does not exist.

## Technical

- **Database triggers back up the service rules.** Even a coding mistake cannot edit an issued challan, the ledger, the cashbook or the audit log.
- **KV stands in for R2** until R2 is enabled on the Cloudflare account, which needs a payment card. The code uses R2 as soon as the binding exists.
- **Excel files come from a small built-in writer** instead of ExcelJS, to stay under the 3 MB Worker limit on the free plan.
- **Session rollover is one operation.** It closes the session, copies classes, promotes students and carries balances as two entries that cancel.
- **TanStack Table stays on version 8.** All dependency versions are exact.
- **Demo data is made by the real services,** so it follows every rule. The load file lifts the triggers and restores them at the end.

## Design

- **Both shadcn/ui and Astryx are used:** shadcn for controls, as specified, and Astryx because the owner asked for it. Hairline draws the empty states, and Lucide supplies the interface icons. The Unslop and Hallmark guides are installed in `.claude/skills` and set the visual rules.
- **One accent, board green, on near-neutral surfaces.** Copy colours appear only where a challan does.
- **The perforated line is the signature detail,** used where something is torn off or totalled.
- **Light theme only.** The specification did not ask for a dark one.

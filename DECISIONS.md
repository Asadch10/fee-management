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
- **The new challan design is a new template version.** Challans issued before it reprint exactly as they were.
- **Payment details are frozen when a challan is issued,** like the student and the fees. Changing a QR code or WhatsApp number affects challans issued after that. To update an issued one, void and reissue it.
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

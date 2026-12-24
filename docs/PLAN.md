# Plan and status

The build followed the ten phases in the specification. Choices are in [DECISIONS.md](../DECISIONS.md).

## Data model

Every school table carries `tenant_id`.

| Area | Tables |
| --- | --- |
| Sign-in | user, session, account, verification, rate_limit |
| School | tenants, roles, memberships, counters, files, audit_log |
| Setup | academic_sessions, classes, sections, fee_components, fee_packages, discount_types, expense_categories, cash_accounts, payment_methods, custom_fields, designations |
| Documents | document_templates, template_versions |
| Students | families, students, enrollments, guardians, student_guardians, family_link_history, student_fee_versions |
| Billing | challans, challan_prints, generation_jobs |
| Money | ledger_entries, payments, payment_allocations, cashbook_entries, account_transfers |
| Staff and costs | staff, salary_history, salary_records, salary_payments, expenses |

What a student owes is the sum of `ledger_entries`. What an account holds is the sum of `cashbook_entries`. A challan's status is worked out from `payment_allocations`.

## Phases

| Phase | Built |
| --- | --- |
| 1. Foundation | Separate schools, sign-in, roles, audit log, files, layout |
| 2. Setup | Registration, setup checklist, settings, numbering, custom fields |
| 3. Students | Admission, guardians, families, promotion, withdrawal, fee versions |
| 4. Challans | Drafts, generation in batches, issue, freeze, void and reissue |
| 5. Documents | Template editor with versions, printing, PDF |
| 6. Payments | Part payments, proof, approval, receipts, reversal, late fees |
| 7. Recovery | Filters, class totals, Excel, defaulter list |
| 8. Staff and costs | Staff, salaries, expenses, cashbook, transfers |
| 9. Reports | Statement, dashboard, PDF and Excel |
| 10. Hardening | Isolation tests, database guards, session rollover, demo data, deployment |

## What was tested

- **Rules and isolation:** 55 automated tests on a real local D1 database. They cover separation between schools, roles, numbering when requests race, double submission, overpayment, approval, reversal, frozen challans and payment details, fee changes, sibling discounts, late fees, reports and rollover.
- **Through the interface:** 28 browser checks against the built Worker. They cover registering a school, uploading a payment QR code and scanning it back from the printed challan, admission, generating and issuing, payment with proof, approval by a second person, receipts, reversal, void and reissue, template versions, expenses, salaries, downloads and what each role can reach.
- **By eye:** main pages at desktop width, and a selection at phone width.

## Not tested

- **Printing on a real A4 printer,** which the specification asks for. The layout was checked on screen and in PDF only.
- **Late fees, session rollover and transfers in the browser.** Late fees and rollover have automated tests of their rules; the screens were only viewed.
- **Heavy use on the live site,** such as many schools or very large classes.

## Open questions

1. Should late fees be posted automatically each day, or stay as a button?
2. Should a family be able to pay for several children in one payment?
3. Is one login per school enough, or do some owners run several branches?
4. Which bank copy details do your banks require?
5. When is Urdu printing needed? It requires a different font in PDFs.
6. Should the dashboard layout be per user instead of per school?

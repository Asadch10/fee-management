-- The rules that must hold even if application code is wrong. A failed guard aborts the whole D1 batch.
CREATE TRIGGER ledger_no_update BEFORE UPDATE ON ledger_entries BEGIN SELECT RAISE(ABORT, 'guard: Ledger entries are never changed'); END;
--> statement-breakpoint
CREATE TRIGGER ledger_no_delete BEFORE DELETE ON ledger_entries BEGIN SELECT RAISE(ABORT, 'guard: Ledger entries are never deleted'); END;
--> statement-breakpoint
CREATE TRIGGER cashbook_no_update BEFORE UPDATE ON cashbook_entries BEGIN SELECT RAISE(ABORT, 'guard: Cashbook entries are never changed'); END;
--> statement-breakpoint
CREATE TRIGGER cashbook_no_delete BEFORE DELETE ON cashbook_entries BEGIN SELECT RAISE(ABORT, 'guard: Cashbook entries are never deleted'); END;
--> statement-breakpoint
CREATE TRIGGER allocations_no_update BEFORE UPDATE ON payment_allocations BEGIN SELECT RAISE(ABORT, 'guard: Payment allocations are never changed'); END;
--> statement-breakpoint
CREATE TRIGGER allocations_no_delete BEFORE DELETE ON payment_allocations BEGIN SELECT RAISE(ABORT, 'guard: Payment allocations are never deleted'); END;
--> statement-breakpoint
CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT, 'guard: The audit log is never changed'); END;
--> statement-breakpoint
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT, 'guard: The audit log is never deleted'); END;
--> statement-breakpoint
CREATE TRIGGER template_versions_no_update BEFORE UPDATE ON template_versions BEGIN SELECT RAISE(ABORT, 'guard: Template versions are never changed'); END;
--> statement-breakpoint
CREATE TRIGGER template_versions_no_delete BEFORE DELETE ON template_versions BEGIN SELECT RAISE(ABORT, 'guard: Template versions are never deleted'); END;
--> statement-breakpoint
CREATE TRIGGER fee_versions_no_update BEFORE UPDATE ON student_fee_versions BEGIN SELECT RAISE(ABORT, 'guard: Fee versions are never changed'); END;
--> statement-breakpoint
CREATE TRIGGER fee_versions_no_delete BEFORE DELETE ON student_fee_versions BEGIN SELECT RAISE(ABORT, 'guard: Fee versions are never deleted'); END;
--> statement-breakpoint
CREATE TRIGGER challans_no_delete BEFORE DELETE ON challans BEGIN SELECT RAISE(ABORT, 'guard: Challans are never deleted'); END;
--> statement-breakpoint
CREATE TRIGGER challans_frozen BEFORE UPDATE ON challans WHEN OLD.lifecycle <> 'DRAFT' AND (
  OLD.lifecycle = 'VOID' OR NEW.lifecycle NOT IN ('ISSUED', 'VOID') OR NEW.tenant_id IS NOT OLD.tenant_id OR NEW.number IS NOT OLD.number OR NEW.student_id IS NOT OLD.student_id
  OR NEW.month IS NOT OLD.month OR NEW.due_date IS NOT OLD.due_date OR NEW.lines IS NOT OLD.lines OR NEW.discounts IS NOT OLD.discounts OR NEW.net_paisa IS NOT OLD.net_paisa
  OR NEW.previous_paisa IS NOT OLD.previous_paisa OR NEW.snapshot IS NOT OLD.snapshot OR NEW.template_version_id IS NOT OLD.template_version_id OR NEW.issued_at IS NOT OLD.issued_at OR NEW.notes IS NOT OLD.notes
) BEGIN SELECT RAISE(ABORT, 'guard: An issued challan never changes'); END;
--> statement-breakpoint
CREATE TRIGGER challans_issue_complete BEFORE UPDATE ON challans WHEN OLD.lifecycle = 'DRAFT' AND NEW.lifecycle = 'ISSUED' AND (NEW.number IS NULL OR NEW.snapshot IS NULL OR NEW.template_version_id IS NULL)
BEGIN SELECT RAISE(ABORT, 'guard: A challan needs a number and a snapshot to be issued'); END;
--> statement-breakpoint
CREATE TRIGGER challans_start_as_draft BEFORE INSERT ON challans WHEN NEW.lifecycle <> 'DRAFT' BEGIN SELECT RAISE(ABORT, 'guard: A challan starts as a draft'); END;
--> statement-breakpoint
CREATE TRIGGER challans_void_unpaid BEFORE UPDATE ON challans WHEN NEW.lifecycle = 'VOID' AND OLD.lifecycle = 'ISSUED'
  AND (SELECT coalesce(sum(amount_paisa), 0) FROM payment_allocations WHERE tenant_id = OLD.tenant_id AND challan_id = OLD.id) <> 0
BEGIN SELECT RAISE(ABORT, 'guard: Reverse the payments on this challan before voiding it'); END;
--> statement-breakpoint
CREATE TRIGGER payments_no_delete BEFORE DELETE ON payments BEGIN SELECT RAISE(ABORT, 'guard: Payments are never deleted'); END;
--> statement-breakpoint
CREATE TRIGGER payments_frozen BEFORE UPDATE ON payments WHEN
  NEW.tenant_id IS NOT OLD.tenant_id OR NEW.student_id IS NOT OLD.student_id OR NEW.amount_paisa IS NOT OLD.amount_paisa OR NEW.method_id IS NOT OLD.method_id OR NEW.account_id IS NOT OLD.account_id OR NEW.date IS NOT OLD.date
  OR NEW.reference IS NOT OLD.reference OR NEW.proof_file_id IS NOT OLD.proof_file_id OR (OLD.receipt_no IS NOT NULL AND NEW.receipt_no IS NOT OLD.receipt_no) OR (OLD.receipt_snapshot IS NOT NULL AND NEW.receipt_snapshot IS NOT OLD.receipt_snapshot)
  OR NOT ((OLD.state = 'PENDING' AND NEW.state IN ('POSTED', 'REJECTED')) OR (OLD.state = 'POSTED' AND NEW.state = 'REVERSED'))
BEGIN SELECT RAISE(ABORT, 'guard: A recorded payment never changes'); END;
--> statement-breakpoint
CREATE TRIGGER payments_second_person BEFORE UPDATE ON payments WHEN OLD.state = 'PENDING' AND NEW.decided_by IS OLD.recorded_by BEGIN SELECT RAISE(ABORT, 'guard: The person who recorded a payment cannot approve it'); END;
--> statement-breakpoint
CREATE TRIGGER payments_manual_proof BEFORE INSERT ON payments WHEN NEW.manual = 1 AND NEW.proof_file_id IS NULL BEGIN SELECT RAISE(ABORT, 'guard: Marking a challan as paid needs proof of payment'); END;
--> statement-breakpoint
CREATE TRIGGER ledger_payment_is_real BEFORE INSERT ON ledger_entries WHEN NEW.kind IN ('payment', 'payment_reversal') AND NOT EXISTS (
  SELECT 1 FROM payments p WHERE p.id = NEW.payment_id AND p.tenant_id = NEW.tenant_id AND p.student_id = NEW.student_id AND p.amount_paisa = abs(NEW.amount_paisa) AND p.state = CASE NEW.kind WHEN 'payment' THEN 'POSTED' ELSE 'REVERSED' END)
BEGIN SELECT RAISE(ABORT, 'guard: This payment was already decided'); END;
--> statement-breakpoint
CREATE TRIGGER ledger_no_overpayment BEFORE INSERT ON ledger_entries WHEN NEW.kind = 'payment'
  AND (SELECT coalesce(sum(amount_paisa), 0) FROM ledger_entries WHERE tenant_id = NEW.tenant_id AND student_id = NEW.student_id) + NEW.amount_paisa < 0
BEGIN SELECT RAISE(ABORT, 'guard: This is more than the student owes'); END;
--> statement-breakpoint
CREATE TRIGGER ledger_challan_state BEFORE INSERT ON ledger_entries WHEN NEW.kind IN ('challan', 'void') AND NOT EXISTS (
  SELECT 1 FROM challans c WHERE c.id = NEW.challan_id AND c.tenant_id = NEW.tenant_id AND c.net_paisa = abs(NEW.amount_paisa) AND c.lifecycle = CASE NEW.kind WHEN 'challan' THEN 'ISSUED' ELSE 'VOID' END)
BEGIN SELECT RAISE(ABORT, 'guard: The challan changed while you were working. Refresh and try again.'); END;
--> statement-breakpoint
CREATE TRIGGER allocations_valid BEFORE INSERT ON payment_allocations WHEN NOT EXISTS (
  SELECT 1 FROM challans c JOIN payments p ON p.id = NEW.payment_id AND p.tenant_id = NEW.tenant_id AND p.student_id = c.student_id
  WHERE c.id = NEW.challan_id AND c.tenant_id = NEW.tenant_id AND c.lifecycle = 'ISSUED' AND p.state = CASE WHEN NEW.amount_paisa > 0 THEN 'POSTED' ELSE 'REVERSED' END
  AND (SELECT coalesce(sum(a.amount_paisa), 0) FROM payment_allocations a WHERE a.tenant_id = NEW.tenant_id AND a.challan_id = NEW.challan_id) + NEW.amount_paisa BETWEEN 0 AND c.net_paisa)
BEGIN SELECT RAISE(ABORT, 'guard: The challan changed while you were working. Refresh and try again.'); END;
--> statement-breakpoint
CREATE TRIGGER salary_not_overpaid BEFORE INSERT ON salary_payments WHEN NEW.amount_paisa + (SELECT coalesce(sum(amount_paisa), 0) FROM salary_payments WHERE tenant_id = NEW.tenant_id AND record_id = NEW.record_id AND reversed_at IS NULL)
  > (SELECT net_paisa FROM salary_records WHERE tenant_id = NEW.tenant_id AND id = NEW.record_id)
BEGIN SELECT RAISE(ABORT, 'guard: This is more than the salary still pending'); END;

-- The due date of an issued challan may now be moved. Everything else on it stays locked, and a void challan stays locked completely.
DROP TRIGGER challans_frozen;--> statement-breakpoint
CREATE TRIGGER challans_frozen BEFORE UPDATE ON challans WHEN OLD.lifecycle <> 'DRAFT' AND (
  OLD.lifecycle = 'VOID' OR NEW.lifecycle NOT IN ('ISSUED', 'VOID') OR NEW.tenant_id IS NOT OLD.tenant_id OR NEW.number IS NOT OLD.number OR NEW.student_id IS NOT OLD.student_id
  OR NEW.month IS NOT OLD.month OR (NEW.due_date IS NOT OLD.due_date AND NEW.lifecycle <> 'ISSUED') OR NEW.lines IS NOT OLD.lines OR NEW.discounts IS NOT OLD.discounts OR NEW.net_paisa IS NOT OLD.net_paisa
  OR NEW.previous_paisa IS NOT OLD.previous_paisa OR NEW.snapshot IS NOT OLD.snapshot OR NEW.template_version_id IS NOT OLD.template_version_id OR NEW.issued_at IS NOT OLD.issued_at OR NEW.notes IS NOT OLD.notes
) BEGIN SELECT RAISE(ABORT, 'guard: An issued challan never changes'); END;

ALTER TABLE job_applications
  DROP CONSTRAINT IF EXISTS job_applications_status_chk;

ALTER TABLE job_applications
  ADD CONSTRAINT job_applications_status_chk CHECK (
    status IN (
      'SAVED',
      'APPLIED',
      'SCREENING',
      'TAKE_HOME_ASSIGNMENT',
      'INTERVIEW',
      'HOLD',
      'OFFER',
      'REJECTED',
      'WITHDRAWN'
    )
  );

namespace CandidateAssessment.Domain;

public enum StaffRole { SuperAdmin, Admin, QuestionAuthor, Interviewer }

/// <summary>Status of one attempt. See the status lifecycle in the design doc.</summary>
public enum AttemptStatus { Invited, InProgress, Completed, Blocked, Expired, Malpractice }

public enum AttemptSectionStatus { InProgress, Closed }

public enum SectionCloseReason { Finished, TimeUp, ClosedByAdmin, Malpractice }

public enum SetStatus { Active, Retired }

public enum ProctorEventType { TabHidden, TabVisible, WindowResized, BackNavigation, CopyPaste, FullScreenExit, ScreenshotKey, FocusLost }

public enum FeedbackOutcome { Proceed, Hold, Reject }

/// <summary>How a candidate came to apply (recorded at registration; optional).</summary>
public enum ReferralSource { EmployeeReferral, JobPortal, CompanyWebsite, LinkedIn, CampusDrive, Consultancy, WalkIn, Other }

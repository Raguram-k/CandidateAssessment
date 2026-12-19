namespace CandidateAssessment.Domain;

/// <summary>A business rule was broken. The API turns this into a 422 response with the message.</summary>
public class DomainRuleException(string message) : Exception(message);

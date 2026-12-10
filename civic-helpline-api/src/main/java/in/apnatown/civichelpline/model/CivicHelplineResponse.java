package in.apnatown.civichelpline.model;

import java.time.Instant;
import java.util.List;

/**
 * Envelope payload returned by GET /api/civic-helplines.
 */
public record CivicHelplineResponse(
    String service,
    String version,
    String city,
    int count,
    Instant generatedAt,
    List<CivicHelpline> helplines
) {}

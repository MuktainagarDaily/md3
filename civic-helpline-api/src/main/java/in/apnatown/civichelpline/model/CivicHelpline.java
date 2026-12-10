package in.apnatown.civichelpline.model;

/**
 * Structured representation of a civic or emergency helpline contact
 * served by the standalone ApnaTown Spring Boot API.
 */
public record CivicHelpline(
    String id,
    String citySlug,
    String cityName,
    String category,
    String departmentName,
    String departmentNameMr,
    String helplineNumber,
    String emergencyNumber,
    String officeAddress,
    String visitingHours,
    boolean is24x7,
    boolean verified,
    String scope
) {}

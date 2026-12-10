package in.apnatown.civichelpline.service;

import in.apnatown.civichelpline.model.CivicHelpline;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * Provides curated town-scoped and universal civic helpline records.
 * Designed as an academic Spring Boot microservice that complements
 * ApnaTown's primary PostgreSQL / Lovable Cloud backend.
 */
@Service
public class CivicHelplineService {

    private static final List<CivicHelpline> DIRECTORY = List.of(
        // Muktainagar
        new CivicHelpline(
            "muktainagar-municipal",
            "muktainagar",
            "Muktainagar",
            "municipal",
            "Muktainagar Nagar Panchayat",
            "मुक्ताईनगर नगरपंचायत",
            "02583-222103",
            "112",
            "Nagar Panchayat Complex, Shivaji Chowk, Muktainagar",
            "10:30 AM - 05:30 PM (Mon-Sat)",
            false,
            true,
            "town"
        ),
        new CivicHelpline(
            "muktainagar-water",
            "muktainagar",
            "Muktainagar",
            "water",
            "Muktainagar Water Supply Dept",
            "मुक्ताईनगर पाणी पुरवठा विभाग",
            "02583-222101",
            "1916",
            "Near Old Water Tank, Main Road, Muktainagar",
            "10:30 AM - 05:30 PM (Mon-Sat)",
            false,
            true,
            "town"
        ),
        new CivicHelpline(
            "muktainagar-police",
            "muktainagar",
            "Muktainagar",
            "police",
            "Muktainagar Police Station",
            "मुक्ताईनगर पोलीस स्टेशन",
            "02583-234333",
            "112",
            "Station Road, Muktainagar, Dist. Jalgaon",
            "24 Hours Open",
            true,
            true,
            "town"
        ),
        new CivicHelpline(
            "muktainagar-hospital",
            "muktainagar",
            "Muktainagar",
            "medical",
            "Sub-District Rural Hospital, Muktainagar",
            "उपजिल्हा ग्रामीण रुग्णालय, मुक्ताईनगर",
            "02583-234244",
            "108",
            "Bodwad Road, Muktainagar",
            "24x7 Emergency Casualty",
            true,
            true,
            "town"
        ),

        // Maval / Parandwadi / Talegaon
        new CivicHelpline(
            "maval-panchayat",
            "maval",
            "Maval",
            "municipal",
            "Maval Panchayat Samiti & Tahsil Control",
            "मावळ पंचायत समिती व तहसील नियंत्रण कक्ष",
            "02114-222234",
            "1077",
            "Administrative Building, Vadgaon Maval, Pune",
            "10:00 AM - 05:45 PM (Mon-Sat)",
            false,
            true,
            "town"
        ),
        new CivicHelpline(
            "maval-talegaon-council",
            "maval",
            "Maval",
            "municipal",
            "Talegaon Dabhade Municipal Council",
            "तळेगाव दाभाडे नगरपरिषद",
            "02114-222344",
            "112",
            "Nagar Parishad Bhavan, Talegaon Dabhade, Maval",
            "10:00 AM - 05:30 PM (Mon-Sat)",
            false,
            true,
            "town"
        ),
        new CivicHelpline(
            "maval-police",
            "maval",
            "Maval",
            "police",
            "Talegaon MIDC & Parandwadi Beat Police",
            "तळेगाव एमआयडीसी व परंदवडी पोलीस चौकी",
            "02114-222100",
            "112",
            "MIDC Road, Near Parandwadi Phata, Taluka Maval",
            "24 Hours Open",
            true,
            true,
            "town"
        ),
        new CivicHelpline(
            "maval-electricity",
            "maval",
            "Maval",
            "electricity",
            "MSEDCL Maval & Talegaon Fault Center",
            "महावितरण मावळ व तळेगाव उपविभाग",
            "1912",
            "02114-223110",
            "MSEDCL Sub-Division, Talegaon Station Road, Maval",
            "24x7 Fault Desk",
            true,
            true,
            "town"
        ),

        // Bhusawal
        new CivicHelpline(
            "bhusawal-municipal",
            "bhusawal",
            "Bhusawal",
            "municipal",
            "Bhusawal Municipal Council",
            "भुसावळ नगरपरिषद",
            "02582-222233",
            "112",
            "Municipal Office, Near Railway Station, Bhusawal",
            "10:30 AM - 05:30 PM (Mon-Sat)",
            false,
            true,
            "town"
        ),
        new CivicHelpline(
            "bhusawal-hospital",
            "bhusawal",
            "Bhusawal",
            "medical",
            "Bhusawal Trauma & Rural Hospital",
            "भुसावळ ट्रॉमा व ग्रामीण रुग्णालय",
            "02582-222455",
            "108",
            "NH-6 Highway Road, Bhusawal",
            "24x7 Emergency Casualty",
            true,
            true,
            "town"
        ),

        // Varangaon & Bodwad
        new CivicHelpline(
            "varangaon-municipal",
            "varangaon",
            "Varangaon",
            "municipal",
            "Varangaon Municipal Council",
            "वरणगाव नगरपरिषद",
            "02582-244100",
            "112",
            "Main Bazaar Road, Varangaon, Jalgaon",
            "10:30 AM - 05:30 PM (Mon-Sat)",
            false,
            true,
            "town"
        ),
        new CivicHelpline(
            "bodwad-municipal",
            "bodwad",
            "Bodwad",
            "municipal",
            "Bodwad Nagar Panchayat",
            "बोदवड नगरपंचायत",
            "02582-255100",
            "112",
            "Station Road, Bodwad, Dist. Jalgaon",
            "10:30 AM - 05:30 PM (Mon-Sat)",
            false,
            true,
            "town"
        ),

        // Pune
        new CivicHelpline(
            "pune-pmc-care",
            "pune",
            "Pune",
            "municipal",
            "Pune Municipal Corporation (PMC) Care",
            "पुणे महानगरपालिका (PMC Care)",
            "1800-103-0222",
            "112",
            "PMC Main Building, Shivajinagar, Pune",
            "24x7 Citizen Helpline",
            true,
            true,
            "town"
        ),

        // Universal State & National Helplines
        new CivicHelpline(
            "universal-police",
            "all",
            "Maharashtra",
            "police",
            "Emergency Police Control (ERSS)",
            "पोलीस तातडीची मदत नियंत्रण कक्ष",
            "112",
            "100",
            "Statewide Integrated Emergency Response",
            "24x7 Emergency",
            true,
            true,
            "universal"
        ),
        new CivicHelpline(
            "universal-ambulance",
            "all",
            "Maharashtra",
            "medical",
            "108 Emergency Ambulance Service",
            "१०८ तातडीची रुग्णवाहिका सेवा",
            "108",
            "102",
            "Maharashtra Emergency Medical Services",
            "24x7 Emergency",
            true,
            true,
            "universal"
        ),
        new CivicHelpline(
            "universal-fire",
            "all",
            "Maharashtra",
            "fire",
            "Fire & Rescue Emergency",
            "अग्निशमन व बचाव सेवा",
            "101",
            "112",
            "Municipal Fire Control Room",
            "24x7 Emergency",
            true,
            true,
            "universal"
        ),
        new CivicHelpline(
            "universal-msedcl",
            "all",
            "Maharashtra",
            "electricity",
            "MSEDCL Power Outage Helpline",
            "महावितरण वीज तक्रार केंद्र",
            "1912",
            "19120",
            "Maharashtra State Electricity Distribution Co.",
            "24x7 Toll-Free",
            true,
            true,
            "universal"
        ),
        new CivicHelpline(
            "universal-women",
            "all",
            "Maharashtra",
            "women_child",
            "Women & Senior Citizen Helpline",
            "महिला व ज्येष्ठ नागरिक हेल्पलाईन",
            "1091",
            "181",
            "State Women Safety Desk",
            "24x7 Helpline",
            true,
            true,
            "universal"
        )
    );

    public List<CivicHelpline> findHelplines(String city, String category, String query) {
        String normalizedCity = normalize(city);
        String normalizedCategory = normalize(category);
        String normalizedQuery = normalize(query);

        return DIRECTORY.stream()
            .filter(item -> matchesCity(item, normalizedCity))
            .filter(item -> normalizedCategory.isEmpty() || "all".equals(normalizedCategory)
                || item.category().equalsIgnoreCase(normalizedCategory))
            .filter(item -> normalizedQuery.isEmpty() || matchesQuery(item, normalizedQuery))
            .toList();
    }

    public Optional<CivicHelpline> findById(String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        return DIRECTORY.stream()
            .filter(item -> item.id().equalsIgnoreCase(id.trim()))
            .findFirst();
    }

    private boolean matchesCity(CivicHelpline item, String normalizedCity) {
        if (normalizedCity.isEmpty() || "all".equals(normalizedCity)) {
            return true;
        }
        return item.citySlug().equalsIgnoreCase(normalizedCity) || "universal".equals(item.scope());
    }

    private boolean matchesQuery(CivicHelpline item, String query) {
        String combined = String.join(" ",
            item.departmentName(),
            item.departmentNameMr(),
            item.category(),
            item.cityName(),
            item.helplineNumber(),
            item.emergencyNumber(),
            item.officeAddress()
        ).toLowerCase(Locale.ROOT);
        return combined.contains(query);
    }

    private String normalize(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }
}

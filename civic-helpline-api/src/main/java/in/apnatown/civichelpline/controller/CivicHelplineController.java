package in.apnatown.civichelpline.controller;

import in.apnatown.civichelpline.model.CivicHelpline;
import in.apnatown.civichelpline.model.CivicHelplineResponse;
import in.apnatown.civichelpline.service.CivicHelplineService;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class CivicHelplineController {

    private static final String SERVICE_NAME = "apnatown-civic-helpline-api";
    private static final String API_VERSION = "1.0.0";

    private final CivicHelplineService helplineService;

    public CivicHelplineController(CivicHelplineService helplineService) {
        this.helplineService = helplineService;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of(
            "status", "UP",
            "service", SERVICE_NAME,
            "version", API_VERSION,
            "timestamp", Instant.now().toString()
        );
    }

    @GetMapping("/civic-helplines")
    public CivicHelplineResponse listHelplines(
        @RequestParam(name = "city", required = false, defaultValue = "all") String city,
        @RequestParam(name = "category", required = false) String category,
        @RequestParam(name = "q", required = false) String query
    ) {
        String normalizedCity = (city == null || city.isBlank()) ? "all" : city.trim().toLowerCase();
        List<CivicHelpline> helplines = helplineService.findHelplines(normalizedCity, category, query);
        return new CivicHelplineResponse(
            SERVICE_NAME,
            API_VERSION,
            normalizedCity,
            helplines.size(),
            Instant.now(),
            helplines
        );
    }

    @GetMapping("/civic-helplines/{id}")
    public ResponseEntity<Object> getHelplineById(@PathVariable("id") String id) {
        return helplineService.findById(id)
            .<ResponseEntity<Object>>map(ResponseEntity::ok)
            .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of(
                "error", "Not Found",
                "message", "Civic helpline not found for id: " + id,
                "status", 404
            )));
    }
}

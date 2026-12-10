package in.apnatown.civichelpline;

import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class CivicHelplineControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void healthEndpointReturnsUpStatus() throws Exception {
        mockMvc.perform(get("/api/health"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status", is("UP")))
            .andExpect(jsonPath("$.service", is("apnatown-civic-helpline-api")));
    }

    @Test
    void listHelplinesFiltersByCityAndIncludesUniversalNumbers() throws Exception {
        mockMvc.perform(get("/api/civic-helplines")
                .param("city", "muktainagar")
                .header("Origin", "http://localhost:5173"))
            .andExpect(status().isOk())
            .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"))
            .andExpect(jsonPath("$.service", is("apnatown-civic-helpline-api")))
            .andExpect(jsonPath("$.city", is("muktainagar")))
            .andExpect(jsonPath("$.count", greaterThanOrEqualTo(5)))
            .andExpect(jsonPath("$.helplines[*].id", hasItem("muktainagar-municipal")))
            .andExpect(jsonPath("$.helplines[*].id", hasItem("universal-police")));
    }

    @Test
    void listHelplinesSupportsCategoryAndKeywordFilters() throws Exception {
        mockMvc.perform(get("/api/civic-helplines")
                .param("city", "maval")
                .param("category", "police"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.helplines[*].id", hasItem("maval-police")))
            .andExpect(jsonPath("$.helplines[*].category", hasItem("police")));

        mockMvc.perform(get("/api/civic-helplines")
                .param("city", "muktainagar")
                .param("q", "water"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.helplines[0].id", is("muktainagar-water")))
            .andExpect(jsonPath("$.helplines[0].helplineNumber", is("02583-222101")));
    }

    @Test
    void getHelplineByIdReturnsRecordOrStructured404() throws Exception {
        mockMvc.perform(get("/api/civic-helplines/muktainagar-municipal"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.departmentName", is("Muktainagar Nagar Panchayat")))
            .andExpect(jsonPath("$.helplineNumber", is("02583-222103")));

        mockMvc.perform(get("/api/civic-helplines/does-not-exist"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.status", is(404)))
            .andExpect(jsonPath("$.error", is("Not Found")));
    }
}

package com.TIMS.NFC_Attendance;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.TIMS.NFC_Attendance.model.Tap;
import com.TIMS.NFC_Attendance.repository.TagRepository;
import com.TIMS.NFC_Attendance.repository.TapRepository;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class AttendanceApiTests {

    @Value("${local.server.port}")
    private int port;

    @Autowired
    private TagRepository tags;

    @Autowired
    private TapRepository taps;

    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    @BeforeEach
    void cleanDatabase() {
        taps.deleteAll();
        tags.deleteAll();
    }

    @Test
    void authorizeThenMarkIsAcceptedAndSecondTapIsDuplicate() throws Exception {
        HttpResponse<String> authorized = post("/api/cards/authorize",
                """
                {"uid":"04:A1:B2:C3","rollNumber":"21CS001"}
                """);
        assertEquals(200, authorized.statusCode(), authorized.body());
        assertTrue(authorized.body().contains("\"uid\":\"04A1B2C3\""), authorized.body());
        assertTrue(authorized.body().contains("\"rollNumber\":\"21CS001\""), authorized.body());

        HttpResponse<String> first = post("/api/attendance/mark", """
                {"uid":"04A1B2C3"}
                """);
        assertEquals(200, first.statusCode(), first.body());
        assertTrue(first.body().contains("\"status\":\"ACCEPTED\""), first.body());
        assertTrue(first.body().contains("\"rollNumber\":\"21CS001\""), first.body());

        HttpResponse<String> second = post("/api/attendance/mark", """
                {"uid":"04A1B2C3"}
                """);
        assertEquals(200, second.statusCode(), second.body());
        assertTrue(second.body().contains("\"status\":\"DUPLICATE\""), second.body());
    }

    @Test
    void reAuthorizingToAnotherStudentIsRejected() throws Exception {
        assertEquals(200, post("/api/cards/authorize", """
                {"uid":"04A1B2C3","rollNumber":"21CS001"}
                """).statusCode());

        HttpResponse<String> conflict = post("/api/cards/authorize", """
                {"uid":"04A1B2C3","rollNumber":"21CS002"}
                """);
        assertEquals(409, conflict.statusCode(), conflict.body());
        assertTrue(conflict.body().contains("already linked"), conflict.body());
    }

    @Test
    void unknownCardReturnsUnknownWithoutStudent() throws Exception {
        HttpResponse<String> response = post("/api/attendance/mark", """
                {"uid":"DEADBEEF"}
                """);
        assertEquals(200, response.statusCode(), response.body());
        assertTrue(response.body().contains("\"status\":\"UNKNOWN\""), response.body());
        assertTrue(response.body().contains("\"rollNumber\":null"), response.body());
    }

    @Test
    void demoNormalModeTrustsCardDataAndSaysItIsInsecure() throws Exception {
        assertEquals(200, post("/api/cards/authorize", """
                {"uid":"04A1B2C3","rollNumber":"21CS001"}
                """).statusCode());

        HttpResponse<String> response = post("/api/demo/normal/mark", """
                {"rollNumber":"21CS001"}
                """);
        assertEquals(200, response.statusCode(), response.body());
        assertTrue(response.body().contains("\"status\":\"ACCEPTED\""), response.body());
        assertTrue(response.body().contains("NORMAL_TAG_INSECURE"), response.body());
        assertTrue(response.body().contains("INSECURE DEMO"), response.body());

        assertTrue(taps.findAll().stream()
                .anyMatch(tap -> tap.getSource() == Tap.Source.CARD_DATA));
    }

    @Test
    void existingTapAndReportEndpointsStillWork() throws Exception {
        HttpResponse<String> tap = post("/api/taps", """
                {"uid":"04A1B2C3"}
                """);
        assertEquals(200, tap.statusCode(), tap.body());
        assertTrue(tap.body().contains("\"status\":\"UNKNOWN\""), tap.body());

        HttpResponse<String> tapsResponse = get("/api/taps");
        assertEquals(200, tapsResponse.statusCode(), tapsResponse.body());
        assertTrue(tapsResponse.body().contains("04A1B2C3"), tapsResponse.body());

        HttpResponse<String> report = get("/api/report");
        assertEquals(200, report.statusCode(), report.body());
    }

    @Test
    void corsAllowsConfiguredFrontendOrigin() throws Exception {
        HttpRequest preflight = HttpRequest.newBuilder(URI.create(baseUrl() + "/api/attendance/mark"))
                .method("OPTIONS", HttpRequest.BodyPublishers.noBody())
                .header("Origin", "http://frontend.example.com")
                .header("Access-Control-Request-Method", "POST")
                .header("Access-Control-Request-Headers", "content-type")
                .build();

        HttpResponse<String> response = http.send(preflight, HttpResponse.BodyHandlers.ofString());
        assertEquals(200, response.statusCode(), response.body());
        assertEquals("http://frontend.example.com",
                response.headers().firstValue("access-control-allow-origin").orElse(null));
    }

    private HttpResponse<String> post(String path, String json) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl() + path))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build();
        return http.send(request, HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> get(String path) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl() + path)).GET().build();
        return http.send(request, HttpResponse.BodyHandlers.ofString());
    }

    private String baseUrl() {
        return "http://127.0.0.1:" + port;
    }
}

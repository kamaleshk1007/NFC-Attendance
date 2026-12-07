package com.TIMS.NFC_Attendance.config;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class CorsConfig {

    private static final String[] BUILT_IN_ORIGIN_PATTERNS = {
            "https://*.trycloudflare.com",
            "http://localhost:*",
            "http://127.0.0.1:*"
    };

    @Bean
    public WebMvcConfigurer apiCorsConfigurer(
            @Value("${app.cors.allowed-origins:}") String allowedOrigins) {
        String[] envOrigins = Arrays.stream((allowedOrigins == null ? "" : allowedOrigins).split(","))
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                .toArray(String[]::new);

        // Combine built-in patterns with any extra origins from CORS_ALLOWED_ORIGINS,
        // so both keep working. Use allowedOriginPatterns (not allowedOrigins) so
        // wildcard hosts/ports such as https://*.trycloudflare.com are permitted.
        List<String> originPatterns = new ArrayList<>();
        originPatterns.addAll(Arrays.asList(BUILT_IN_ORIGIN_PATTERNS));
        for (String origin : envOrigins) {
            if (!originPatterns.contains(origin)) {
                originPatterns.add(origin);
            }
        }
        String[] patterns = originPatterns.toArray(new String[0]);

        return new WebMvcConfigurer() {
            @Override
            public void addCorsMappings(CorsRegistry registry) {
                registry.addMapping("/api/**")
                        .allowedOriginPatterns(patterns)
                        .allowedMethods("GET", "POST", "OPTIONS")
                        .allowedHeaders("*")
                        .maxAge(3600);
            }
        };
    }
}

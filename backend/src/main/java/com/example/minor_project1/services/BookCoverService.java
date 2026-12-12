package com.example.minor_project1.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Resolves free book cover thumbnails via Open Library Search + Covers API
 * with bounded in-memory caching and zero API key requirement.
 */
@Service
public class BookCoverService {

    private static final long HIT_TTL_MS = 6L * 60 * 60 * 1000;
    private static final long MISS_TTL_MS = 15L * 60 * 1000;
    private static final int MAX_CACHE_ENTRIES = 500;

    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;
    private final Map<String, CacheEntry> cache = new ConcurrentHashMap<>();

    public BookCoverService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(3))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
    }

    public String getCoverUrl(String title, String author) {
        if (title == null || title.trim().isEmpty()) {
            return null;
        }

        String normTitle = title.trim();
        String normAuthor = author != null ? author.trim() : "";
        String cacheKey = normTitle.toLowerCase() + "||" + normAuthor.toLowerCase();

        CacheEntry cached = cache.get(cacheKey);
        long now = System.currentTimeMillis();
        if (cached != null && now < cached.expiresAt) {
            return cached.coverUrl;
        }

        String coverUrl = fetchFromOpenLibrary(normTitle, normAuthor);
        if (coverUrl == null && !normAuthor.isEmpty()) {
            // Retry with title only if author formatting differs in Open Library
            coverUrl = fetchFromOpenLibrary(normTitle, "");
        }

        if (cache.size() >= MAX_CACHE_ENTRIES) {
            cache.clear();
        }
        long ttl = coverUrl != null ? HIT_TTL_MS : MISS_TTL_MS;
        cache.put(cacheKey, new CacheEntry(coverUrl, now + ttl));
        return coverUrl;
    }

    private String fetchFromOpenLibrary(String title, String author) {
        try {
            StringBuilder url = new StringBuilder("https://openlibrary.org/search.json?title=")
                    .append(URLEncoder.encode(title, StandardCharsets.UTF_8));
            if (author != null && !author.isEmpty()) {
                url.append("&author=").append(URLEncoder.encode(author, StandardCharsets.UTF_8));
            }
            url.append("&limit=1&fields=cover_i,isbn");

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url.toString()))
                    .timeout(Duration.ofSeconds(4))
                    .header("User-Agent", "DigitalLibraryManagement/1.0")
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200 || response.body() == null) {
                return null;
            }

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode docs = root.path("docs");
            if (!docs.isArray() || docs.isEmpty()) {
                return null;
            }

            JsonNode first = docs.get(0);
            JsonNode coverId = first.path("cover_i");
            if (coverId.isNumber() && coverId.asLong() > 0) {
                return "https://covers.openlibrary.org/b/id/" + coverId.asLong() + "-M.jpg?default=false";
            }

            JsonNode isbns = first.path("isbn");
            if (isbns.isArray() && !isbns.isEmpty()) {
                String isbn = isbns.get(0).asText("");
                if (!isbn.isEmpty()) {
                    return "https://covers.openlibrary.org/b/isbn/"
                            + URLEncoder.encode(isbn, StandardCharsets.UTF_8)
                            + "-M.jpg?default=false";
                }
            }
            return null;
        } catch (Exception ex) {
            return null;
        }
    }

    private record CacheEntry(String coverUrl, long expiresAt) {}
}

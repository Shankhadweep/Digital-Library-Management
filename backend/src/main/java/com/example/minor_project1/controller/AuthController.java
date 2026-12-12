package com.example.minor_project1.controller;

import com.example.minor_project1.models.User;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/auth")
public class AuthController {

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> getCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof User user)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        boolean isAdmin = user.getAuthorities().stream()
                .anyMatch(a -> "ADMIN".equals(a.getAuthority()));
        String role = isAdmin ? "ADMIN" : "STUDENT";

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("username", user.getUsername());
        body.put("role", role);
        body.put("sourceEntityId", user.getSourceEntityId());
        return ResponseEntity.ok(body);
    }
}

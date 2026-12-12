package com.example.minor_project1.configs;

import com.example.minor_project1.dtos.CreateAdminRequest;
import com.example.minor_project1.repositories.AdminRepository;
import com.example.minor_project1.services.AdminService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

@Component
public class AdminInitializer implements CommandLineRunner {

    private static final Logger logger = LoggerFactory.getLogger(AdminInitializer.class);

    private final AdminRepository adminRepository;
    private final AdminService adminService;

    @Value("${app.admin.name:System Admin}")
    private String adminName;

    @Value("${app.admin.username:}")
    private String adminUsername;

    @Value("${app.admin.password:}")
    private String adminPassword;

    public AdminInitializer(AdminRepository adminRepository, AdminService adminService) {
        this.adminRepository = adminRepository;
        this.adminService = adminService;
    }

    @Override
    public void run(String... args) {
        if (adminUsername == null || adminUsername.trim().isEmpty()
                || adminPassword == null || adminPassword.trim().isEmpty()) {
            logger.info("Initial admin bootstrap skipped: ADMIN_USERNAME or ADMIN_PASSWORD not configured.");
            return;
        }

        if (adminRepository.count() > 0) {
            logger.info("Initial admin bootstrap skipped: admin account(s) already exist.");
            return;
        }

        CreateAdminRequest request = new CreateAdminRequest();
        request.setName((adminName == null || adminName.trim().isEmpty()) ? "System Admin" : adminName.trim());
        request.setUsername(adminUsername.trim());
        request.setPassword(adminPassword.trim());

        try {
            adminService.createAdmin(request);
            logger.info("Initial admin account '{}' created successfully.", request.getUsername());
        } catch (IllegalArgumentException ex) {
            logger.warn("Initial admin bootstrap skipped: {}", ex.getMessage());
        }
    }
}

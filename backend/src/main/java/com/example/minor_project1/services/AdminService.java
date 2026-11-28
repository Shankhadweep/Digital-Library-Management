package com.example.minor_project1.services;

import com.example.minor_project1.dtos.CreateAdminRequest;
import com.example.minor_project1.models.Admin;
import com.example.minor_project1.models.SourceEntityType;
import com.example.minor_project1.models.User;
import com.example.minor_project1.repositories.AdminRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminService {

    @Autowired
    AdminRepository adminRepository;

    @Autowired
    com.example.minor_project1.repositories.UserRepository userRepository;

    @Autowired
    UserService userService;

    @Autowired
    PasswordEncoder passwordEncoder;

    @Transactional
    public Admin createAdmin(CreateAdminRequest createAdminRequest){

        if (createAdminRequest.getUsername() != null && !createAdminRequest.getUsername().trim().isEmpty()) {
            String uname = createAdminRequest.getUsername().trim();
            User existingUser = this.userRepository.findByUsername(uname);
            if (existingUser != null) {
                throw new IllegalArgumentException("Username '" + uname + "' is already taken. Please choose another username.");
            }
        }

        Admin admin = createAdminRequest.convertTo();
        admin = this.adminRepository.save(admin);

        if (createAdminRequest.getUsername() != null && !createAdminRequest.getUsername().trim().isEmpty()) {
            User user = new User();
            user.setUsername(createAdminRequest.getUsername().trim());
            String rawPass = createAdminRequest.getPassword();
            if (rawPass != null && !rawPass.trim().isEmpty()) {
                user.setPassword(passwordEncoder.encode(rawPass.trim()));
            } else {
                user.setPassword(passwordEncoder.encode("admin123"));
            }
            user.setAuthorities("ADMIN");
            user.setSourceEntityId(admin.getId());
            user.setSourceEntityType(SourceEntityType.ADMIN);

            this.userRepository.save(user);
        }

        return admin;
    }
}

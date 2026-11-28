package com.example.minor_project1.dtos;

import com.example.minor_project1.models.Admin;
import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CreateAdminRequest {

    @NotBlank(message = "Admin full name is required")
    private String name;

    @NotBlank(message = "Login username is required")
    private String username;

    @NotBlank(message = "Login password is required")
    private String password;

    public Admin convertTo() {
        Admin admin = new Admin();
        admin.setName(this.name);
        return admin;
    }
}

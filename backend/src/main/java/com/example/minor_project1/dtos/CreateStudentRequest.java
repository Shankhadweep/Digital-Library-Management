package com.example.minor_project1.dtos;

import com.example.minor_project1.models.Student;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.*;

@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class CreateStudentRequest {

    @NotBlank(message = "Student name is required")
    private String name;

    @NotBlank(message = "Department is required")
    private String department;

    @NotBlank(message = "Roll number is required")
    private String rollNumber;

    @NotBlank(message = "Email is required")
    @Email(message = "Valid email is required")
    private String email;

    private String country;

    @NotBlank(message = "Username is required")
    private String username;

    @NotBlank(message = "Password is required")
    private String password;

    public Student convertTo() {
        String cleanDept = this.department != null && !this.department.trim().isEmpty()
                ? this.department.trim().toUpperCase().replace(' ', '_')
                : "GENERAL";

        Student student = new Student();
        student.setName(this.name != null ? this.name.trim() : "");
        student.setDepartment(cleanDept);
        student.setEmail(this.email != null ? this.email.trim() : "");
        student.setRollNumber(this.rollNumber != null ? this.rollNumber.trim() : "");
        student.setCountry(this.country != null ? this.country.trim() : "");

        return student;
    }
}

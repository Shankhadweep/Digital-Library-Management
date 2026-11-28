package com.example.minor_project1.controller;

import com.example.minor_project1.dtos.CreateAdminRequest;
import com.example.minor_project1.dtos.CreateStudentRequest;
import com.example.minor_project1.models.Admin;
import com.example.minor_project1.models.Student;
import com.example.minor_project1.services.AdminService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/admin")
public class AdminController {

    @Autowired
    AdminService adminService;


//    @PostMapping("")             // Anyone can create a student
//    public Student createAdmin(@Valid @RequestBody CreateStudentRequest createStudentRequest){
//
//        return adminService.createAdmin(createStudentRequest);
//    }


    @PostMapping("")         // Only admin can create another admin
    public Admin createAdmin(@Valid @RequestBody CreateAdminRequest createAdminRequest) {       // @RequestBody Converts : incoming JSON data into a Java object
        return adminService.createAdmin(createAdminRequest);
    }

}

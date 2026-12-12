package com.example.minor_project1.controller;

import com.example.minor_project1.dtos.CreateStudentRequest;
import com.example.minor_project1.models.Student;
import com.example.minor_project1.models.User;
import com.example.minor_project1.services.StudentService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/students")
public class studentController {

    @Autowired
    StudentService studentService;

    @PostMapping("")             // Anyone can create a student
    public Student createStudent(@Valid @RequestBody CreateStudentRequest createStudentRequest){

        return studentService.create(createStudentRequest);
    }

    @GetMapping("/departments")
    public java.util.List<String> getDistinctDepartments() {
        return studentService.findDistinctDepartments();
    }

    @GetMapping("/all")
    public java.util.List<Student> getAllStudents(){
        return studentService.findAll();
    }

    @GetMapping("/{studentId}")                    // Admin can view any student; Student can only view their own profile
    public Student getStudentDetails(@PathVariable("studentId") Integer studentId){
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof User user) {
            boolean isAdmin = user.getAuthorities().stream()
                    .anyMatch(a -> "ADMIN".equals(a.getAuthority()));
            if (!isAdmin && !java.util.Objects.equals(user.getSourceEntityId(), studentId)) {
                throw new jakarta.validation.ValidationException("Access denied: students can only view their own profile.");
            }
        }
        return studentService.findById(studentId);
    }

    @GetMapping("/details")                // Only Student can see their own details because here studentId is not present in the librarian(librarian has a librarianId)
    public Student getStudentDetails2(){
//        Integer studentId = null;

        // It gets the details of the currently logged-in user from Spring Security.
        Authentication authentication = SecurityContextHolder
                .getContext()            // This context stores authentication data
                .getAuthentication();      // This method retrieves the authentication object representing the current user's authentication state

        /* authentication.getPrincipal()
        Returns the principal object
        The principal represents who is logged in */

        User user = (User) authentication.getPrincipal();

//        Integer userId = user.getId();

        //student service class method to retrieve the student details;
        // Receive studentId from security context
        return studentService.findById(user.getSourceEntityId());
    }
    

}

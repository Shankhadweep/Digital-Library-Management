package com.example.minor_project1.services;

import com.example.minor_project1.dtos.CreateStudentRequest;
import com.example.minor_project1.models.Student;
import com.example.minor_project1.models.User;
import com.example.minor_project1.repositories.StudentCacheRepository;
import com.example.minor_project1.repositories.StudentRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import org.springframework.transaction.annotation.Transactional;

@Service
public class StudentService {

    @Autowired
    UserService userService;

    @Autowired
    PasswordEncoder passwordEncoder;

    @Autowired
    StudentRepository studentRepository;

    @Autowired
    StudentCacheRepository studentCacheRepository;

    @Autowired
    com.example.minor_project1.repositories.UserRepository userRepository;

    @Transactional
    public Student create(CreateStudentRequest createStudentRequest){

        if (createStudentRequest.getUsername() != null && !createStudentRequest.getUsername().trim().isEmpty()) {
            String uname = createStudentRequest.getUsername().trim();
            User existingUser = this.userRepository.findByUsername(uname);
            if (existingUser != null) {
                throw new IllegalArgumentException("Username '" + uname + "' is already taken. Please choose another username.");
            }
        }

        // Creating a student record / row in the student table
        Student student = createStudentRequest.convertTo();
        student = this.studentRepository.save(student);

        try {
            this.studentCacheRepository.create(student);
        } catch (Exception e) {
            // Redis cache fallback if redis is down
        }

        if (createStudentRequest.getUsername() != null && !createStudentRequest.getUsername().trim().isEmpty()) {
            User user = new User();
            user.setUsername(createStudentRequest.getUsername().trim());
            user.setPassword(passwordEncoder.encode(createStudentRequest.getPassword()));
            user.setAuthorities("STUDENT");
            user.setSourceEntityId(student.getId());
            user.setSourceEntityType(com.example.minor_project1.models.SourceEntityType.STUDENT);
            this.userRepository.save(user);
        }

        return student;

    }

    @Cacheable
    public Student findById(Integer studentId){

        Student student = null;
        try {
            student = this.studentCacheRepository.get(studentId);  // check in cache (Redis)
        } catch (Exception e) {
            // Redis down, query DB
        }

        if(student == null){
            student = this.studentRepository.findById(studentId).orElse(null);

            if(student != null){
                try {
                    this.studentCacheRepository.create(student);
                } catch (Exception e) {
                    // ignore
                }
            }
        }
        return student;
    }

    public java.util.List<Student> findAll(){
        return this.studentRepository.findAll();
    }

    public java.util.List<String> findDistinctDepartments() {
        return this.studentRepository.findDistinctDepartments();
    }

    public void updateStudent(Integer studentId, Student student){
        this.studentRepository.save(student);
    }
}

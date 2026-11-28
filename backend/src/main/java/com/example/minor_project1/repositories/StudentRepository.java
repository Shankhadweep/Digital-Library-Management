package com.example.minor_project1.repositories;

import com.example.minor_project1.models.Student;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

public interface StudentRepository extends JpaRepository<Student, Integer> {

    @Query("SELECT DISTINCT s.department FROM Student s WHERE s.department IS NOT NULL AND TRIM(s.department) <> ''")
    List<String> findDistinctDepartments();
}

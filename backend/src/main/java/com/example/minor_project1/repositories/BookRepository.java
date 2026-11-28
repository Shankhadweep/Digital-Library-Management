package com.example.minor_project1.repositories;

import com.example.minor_project1.models.Book;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface BookRepository extends JpaRepository<Book, Integer> {

    List<Book> findByStudentId(Integer studentId);

    List<Book> findByName(String name);

    List<Book> findByGenre(String genre);

    @Query("SELECT DISTINCT b.genre FROM Book b WHERE b.genre IS NOT NULL AND TRIM(b.genre) <> ''")
    List<String> findDistinctGenres();
}

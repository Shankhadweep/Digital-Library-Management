package com.example.minor_project1.repositories;

import com.example.minor_project1.models.Book;
import com.example.minor_project1.models.Student;
import com.example.minor_project1.models.Transaction;
import com.example.minor_project1.models.TransactionType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface TransactionRepository extends JpaRepository<Transaction, Integer> {

    Transaction findTopByStudentAndBookAndTransactionTypeOrderByIdDesc(Student student, Book book, TransactionType transactionType);

    List<Transaction> findByStudentIdOrderByIdDesc(Integer studentId);

    List<Transaction> findAllByOrderByIdDesc();

    @Modifying
    @Query("UPDATE Transaction t SET t.book = null WHERE t.book.id = :bookId")
    int unlinkBookByBookId(@Param("bookId") Integer bookId);
}

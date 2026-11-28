package com.example.minor_project1.repositories;

import com.example.minor_project1.models.BorrowRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface BorrowRequestRepository extends JpaRepository<BorrowRequest, Integer> {

    List<BorrowRequest> findAllByOrderByRequestedAtDesc();

    Optional<BorrowRequest> findByRequestId(String requestId);

    List<BorrowRequest> findByStudentId(Integer studentId);

    List<BorrowRequest> findByStatus(String status);
}

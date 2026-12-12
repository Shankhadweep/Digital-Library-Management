package com.example.minor_project1.repositories;

import com.example.minor_project1.models.BorrowRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Date;
import java.util.List;
import java.util.Optional;

@Repository
public interface BorrowRequestRepository extends JpaRepository<BorrowRequest, Integer> {

    List<BorrowRequest> findAllByOrderByRequestedAtDesc();

    Optional<BorrowRequest> findByRequestId(String requestId);

    List<BorrowRequest> findByStudentId(Integer studentId);

    List<BorrowRequest> findByStudentIdOrderByRequestedAtDesc(Integer studentId);

    List<BorrowRequest> findByStatus(String status);

    @Modifying
    @Query("DELETE FROM BorrowRequest r WHERE UPPER(r.status) = UPPER(:status) AND r.requestedAt <= :cutoff")
    int deleteExpiredByStatus(@Param("status") String status, @Param("cutoff") Date cutoff);
}

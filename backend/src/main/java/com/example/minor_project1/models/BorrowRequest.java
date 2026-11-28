package com.example.minor_project1.models;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.util.Date;

@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
@Entity
@Table(name = "borrow_requests")
public class BorrowRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(unique = true)
    private String requestId;

    private String requestType; // "ISSUE" or "RETURN"

    private Integer bookId;
    private String bookName;
    private String bookGenre;
    private String bookAuthor;

    private Integer studentId;
    private String studentName;
    private String studentRollNumber;
    private String studentDepartment;

    private String status; // "PENDING", "APPROVED", "REJECTED", "CANCELLED"

    private Long fine;
    private String note;

    @CreationTimestamp
    private Date requestedAt;

    private Date resolvedAt;

    @UpdateTimestamp
    private Date updatedAt;
}

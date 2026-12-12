package com.example.minor_project1.services;

import com.example.minor_project1.models.Book;
import com.example.minor_project1.models.BorrowRequest;
import com.example.minor_project1.repositories.BorrowRequestRepository;
import jakarta.validation.ValidationException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Date;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

@Service
public class BorrowRequestService {

    public static final long APPROVAL_EXPIRY_MS = 24L * 60 * 60 * 1000;

    @Autowired
    private BorrowRequestRepository borrowRequestRepository;

    @Autowired
    private TransactionService transactionService;

    @Autowired
    private BookService bookService;

    @Transactional
    public int purgeExpiredPendingRequests() {
        Date cutoff = new Date(System.currentTimeMillis() - APPROVAL_EXPIRY_MS);
        return borrowRequestRepository.deleteExpiredByStatus("PENDING", cutoff);
    }

    @Transactional
    public BorrowRequest createRequest(BorrowRequest request) {
        purgeExpiredPendingRequests();
        if (request.getRequestId() == null || request.getRequestId().trim().isEmpty()) {
            String prefix = "RETURN".equalsIgnoreCase(request.getRequestType()) ? "req-return-" : "req-issue-";
            request.setRequestId(prefix + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 5));
        }

        if (request.getRequestType() == null || request.getRequestType().trim().isEmpty()) {
            request.setRequestType("ISSUE");
        } else {
            request.setRequestType(request.getRequestType().toUpperCase());
        }

        if ("ISSUE".equalsIgnoreCase(request.getRequestType()) && request.getStudentId() != null && request.getBookName() != null) {
            String reqName = request.getBookName().trim().toLowerCase();

            // Check if student already holds a copy of this title
            List<Book> alreadyIssued = bookService.findBooksIssued(request.getStudentId());
            boolean alreadyHasCopy = (alreadyIssued != null) && alreadyIssued.stream()
                    .anyMatch(b -> b.getName() != null && b.getName().trim().toLowerCase().equals(reqName));
            if (alreadyHasCopy) {
                throw new ValidationException("You already have an active copy of '" + request.getBookName() + "' currently issued. Borrowing multiple copies of the same title is not permitted.");
            }

            // Check if student already has a pending borrow request for this title
            List<BorrowRequest> existingRequests = borrowRequestRepository.findByStudentId(request.getStudentId());
            boolean hasPending = (existingRequests != null) && existingRequests.stream()
                    .anyMatch(r -> "PENDING".equalsIgnoreCase(r.getStatus())
                            && "ISSUE".equalsIgnoreCase(r.getRequestType())
                            && r.getBookName() != null
                            && r.getBookName().trim().toLowerCase().equals(reqName));
            if (hasPending) {
                throw new ValidationException("You already have a pending borrow request for '" + request.getBookName() + "'.");
            }
        }

        request.setStatus("PENDING");
        if (request.getRequestedAt() == null) {
            request.setRequestedAt(new Date());
        }

        return borrowRequestRepository.save(request);
    }

    @Transactional
    public List<BorrowRequest> getAllRequests() {
        purgeExpiredPendingRequests();
        return borrowRequestRepository.findAllByOrderByRequestedAtDesc();
    }

    @Transactional
    public List<BorrowRequest> getRequestsByStudentId(Integer studentId) {
        purgeExpiredPendingRequests();
        return borrowRequestRepository.findByStudentIdOrderByRequestedAtDesc(studentId);
    }

    @Transactional
    public BorrowRequest approveRequest(String requestId) {
        purgeExpiredPendingRequests();
        BorrowRequest request = borrowRequestRepository.findByRequestId(requestId)
                .orElseThrow(() -> new ValidationException("Borrow request not found or expired after 24 hours: " + requestId));

        if ("APPROVED".equalsIgnoreCase(request.getStatus())) {
            return request;
        }

        if ("RETURN".equalsIgnoreCase(request.getRequestType())) {
            Book bookToReturn = null;

            // 1. First check if request.getBookId() matches a book currently issued to this student
            if (request.getBookId() != null) {
                Book candidate = bookService.findById(request.getBookId());
                if (candidate != null && candidate.getStudent() != null
                        && java.util.Objects.equals(candidate.getStudent().getId(), request.getStudentId())) {
                    bookToReturn = candidate;
                }
            }

            // 2. If not matched by bookId, search all books currently issued to this student matching the title
            if (bookToReturn == null && request.getStudentId() != null) {
                List<Book> issuedBooks = bookService.findBooksIssued(request.getStudentId());
                if (issuedBooks != null && !issuedBooks.isEmpty()) {
                    if (request.getBookName() != null && !request.getBookName().trim().isEmpty()) {
                        String reqName = request.getBookName().trim().toLowerCase();
                        bookToReturn = issuedBooks.stream()
                                .filter(b -> b.getName() != null && b.getName().trim().toLowerCase().equals(reqName))
                                .findFirst()
                                .orElse(null);
                    }
                    if (bookToReturn == null && issuedBooks.size() == 1) {
                        bookToReturn = issuedBooks.get(0);
                    }
                }
            }

            if (bookToReturn != null) {
                request.setBookId(bookToReturn.getId());
                try {
                    transactionService.returnTxn(request.getStudentId(), bookToReturn.getId());
                } catch (Exception e) {
                    bookToReturn.setIsAvailable(true);
                    bookToReturn.setStudent(null);
                    bookService.create(bookToReturn);
                }
                request.setNote("Return approved and copy #" + bookToReturn.getId() + " restocked into library inventory");
            } else {
                if (request.getBookId() != null) {
                    Book b = bookService.findById(request.getBookId());
                    if (b != null && b.getStudent() == null) {
                        b.setIsAvailable(true);
                        bookService.create(b);
                    }
                }
                request.setNote("Return approved: Book is now restocked in library inventory");
            }
        } else {
            // Check if student already has a copy of this book issued to prevent double-issuance
            List<Book> alreadyIssued = bookService.findBooksIssued(request.getStudentId());
            String reqName = request.getBookName() != null ? request.getBookName().trim().toLowerCase() : "";
            boolean alreadyHasCopy = (alreadyIssued != null) && alreadyIssued.stream()
                    .anyMatch(b -> b.getName() != null && b.getName().trim().toLowerCase().equals(reqName));

            if (alreadyHasCopy) {
                throw new ValidationException("Cannot approve request: Student already has an active copy of '" + request.getBookName() + "' issued. Multiple copies of the same book title are not permitted.");
            }

            // ISSUE: issue next available free copy of that book title in library
            transactionService.issueNextAvailableCopy(request.getStudentId(), request.getBookName());
            alreadyIssued = bookService.findBooksIssued(request.getStudentId());

            // Identify the exact copy ID that was issued
            if (alreadyIssued != null && !alreadyIssued.isEmpty()) {
                Book matchingCopy = alreadyIssued.stream()
                        .filter(b -> b.getName() != null && b.getName().trim().toLowerCase().equals(reqName))
                        .max((a, b) -> a.getId().compareTo(b.getId()))
                        .orElse(alreadyIssued.get(alreadyIssued.size() - 1));

                if (matchingCopy != null) {
                    request.setBookId(matchingCopy.getId());
                    request.setNote("Approved with next free copy (Book ID #" + matchingCopy.getId() + ")");
                }
            }
        }

        request.setStatus("APPROVED");
        request.setResolvedAt(new Date());
        BorrowRequest savedApprovedRequest = borrowRequestRepository.save(request);

        // Auto-reject competing pending requests for this book if no more free copies exist
        // or if specific copy was requested and has now been issued
        if ("ISSUE".equalsIgnoreCase(request.getRequestType())) {
            autoRejectCompetingIssueRequests(savedApprovedRequest);
        }

        return savedApprovedRequest;
    }

    private void autoRejectCompetingIssueRequests(BorrowRequest approvedRequest) {
        try {
            List<BorrowRequest> pendingRequests = borrowRequestRepository.findByStatus("PENDING");
            if (pendingRequests == null || pendingRequests.isEmpty()) {
                return;
            }

            String approvedBookName = approvedRequest.getBookName() != null ? approvedRequest.getBookName().trim().toLowerCase() : "";
            Integer assignedBookId = approvedRequest.getBookId();

            // Check how many free copies remain for this book title
            List<Book> copies = bookService.findByName(approvedRequest.getBookName());
            long remainingFreeCopies = 0;
            if (copies != null) {
                remainingFreeCopies = copies.stream()
                        .filter(b -> b.getStudent() == null && Boolean.TRUE.equals(b.getIsAvailable()))
                        .count();
            }

            Date now = new Date();
            for (BorrowRequest pending : pendingRequests) {
                if (pending.getRequestId().equals(approvedRequest.getRequestId())) {
                    continue;
                }
                if (!"ISSUE".equalsIgnoreCase(pending.getRequestType())) {
                    continue;
                }

                String pendingBookName = pending.getBookName() != null ? pending.getBookName().trim().toLowerCase() : "";
                boolean sameSpecificCopy = (assignedBookId != null && pending.getBookId() != null && pending.getBookId().equals(assignedBookId));
                boolean sameTitle = (!approvedBookName.isEmpty() && approvedBookName.equals(pendingBookName));

                // Auto-reject competing pending requests for this book title ONLY if ALL copies are exhausted (0 free copies remain)
                if (sameTitle && remainingFreeCopies <= 0) {
                    pending.setStatus("REJECTED");
                    pending.setResolvedAt(now);
                    pending.setNote("Auto-rejected: All copies of '" + approvedRequest.getBookName() + "' have been issued.");
                    borrowRequestRepository.save(pending);
                }
            }
        } catch (Exception e) {
            System.err.println("Warning: Error during auto-rejection of competing requests: " + e.getMessage());
        }
    }

    @Transactional
    public BorrowRequest rejectRequest(String requestId, String note) {
        purgeExpiredPendingRequests();
        BorrowRequest request = borrowRequestRepository.findByRequestId(requestId)
                .orElseThrow(() -> new ValidationException("Borrow request not found or expired after 24 hours: " + requestId));

        request.setStatus("REJECTED");
        request.setResolvedAt(new Date());
        request.setNote(note != null && !note.trim().isEmpty() ? note : "Rejected by Admin");
        return borrowRequestRepository.save(request);
    }

    @Transactional
    public BorrowRequest cancelRequest(String requestId, Integer requesterStudentId, boolean isAdmin) {
        purgeExpiredPendingRequests();
        BorrowRequest request = borrowRequestRepository.findByRequestId(requestId)
                .orElseThrow(() -> new ValidationException("Borrow request not found or expired after 24 hours: " + requestId));

        if (!isAdmin && (requesterStudentId == null || !Objects.equals(request.getStudentId(), requesterStudentId))) {
            throw new ValidationException("Students can only cancel their own borrow/return requests.");
        }

        request.setStatus("CANCELLED");
        request.setResolvedAt(new Date());
        request.setNote(isAdmin ? "Cancelled by Admin" : "Cancelled by student");
        return borrowRequestRepository.save(request);
    }
}

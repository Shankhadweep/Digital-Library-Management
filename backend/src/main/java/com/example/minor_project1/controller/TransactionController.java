package com.example.minor_project1.controller;

import com.example.minor_project1.dtos.ListTransactionDTO;
import com.example.minor_project1.models.Transaction;
import com.example.minor_project1.services.TransactionService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/transactions")
public class TransactionController {

    @Autowired
    TransactionService transactionService;

    @PostMapping("/issue")
    public String issueTxn(@RequestParam("student-id") Integer studentId,
                           @RequestParam("book-id") Integer bookId){

        validateStudentOwnership(studentId);
        return transactionService.issueTxn(studentId, bookId);

    }

    @PostMapping("/issue-next-available")
    public String issueNextAvailableCopy(@RequestParam("student-id") Integer studentId,
                                         @RequestParam("book-name") String bookName){

        validateStudentOwnership(studentId);
        return transactionService.issueNextAvailableCopy(studentId, bookName);

    }

    @PostMapping("/return")
    public String returnTxn(@RequestParam("student-id") Integer studentId,
                            @RequestParam("book-id") Integer bookId){

        validateStudentOwnership(studentId);
        return transactionService.returnTxn(studentId, bookId);
    }

    private void validateStudentOwnership(Integer studentId) {
        org.springframework.security.core.Authentication authentication =
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof com.example.minor_project1.models.User) {
            com.example.minor_project1.models.User user = (com.example.minor_project1.models.User) authentication.getPrincipal();
            boolean isAdmin = user.getAuthorities().stream()
                    .anyMatch(a -> a.getAuthority().equals("ADMIN"));
            if (!isAdmin) {
                Integer sourceEntityId = user.getSourceEntityId();
                if (sourceEntityId == null || !sourceEntityId.equals(studentId)) {
                    throw new jakarta.validation.ValidationException("Students are strictly permitted to issue or return books for themselves only");
                }
            }
        }
    }

    @GetMapping("/all") // admin
    public List<Transaction> getTransactions(@RequestBody(required = false) ListTransactionDTO listTransactionDTO){
        return transactionService.findAll();
    }

    @GetMapping("")   // Accessible by the student (own transactions) or admin (all)
    public List<Transaction> getTransactions(@RequestParam(value = "startDate", required = false) Long startDate,
                                             @RequestParam(value = "endDate", required = false) Long endDate){
        org.springframework.security.core.Authentication authentication =
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof com.example.minor_project1.models.User user) {
            boolean isAdmin = user.getAuthorities().stream()
                    .anyMatch(a -> "ADMIN".equals(a.getAuthority()));
            if (isAdmin) {
                return transactionService.findAll();
            }
            if (user.getSourceEntityId() != null) {
                return transactionService.findByStudentId(user.getSourceEntityId());
            }
        }
        return java.util.Collections.emptyList();
    }


}
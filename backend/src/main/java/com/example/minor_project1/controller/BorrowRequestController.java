package com.example.minor_project1.controller;

import com.example.minor_project1.models.BorrowRequest;
import com.example.minor_project1.models.User;
import com.example.minor_project1.services.BorrowRequestService;
import jakarta.validation.ValidationException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

@RestController
@RequestMapping("/borrow-requests")
public class BorrowRequestController {

    @Autowired
    private BorrowRequestService borrowRequestService;

    // Active SSE connections for instant push notifications (<50ms turnaround)
    private final List<SseEmitter> emitters = new CopyOnWriteArrayList<>();

    private void notifyClients() {
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event()
                        .name("REQUEST_UPDATE")
                        .data(System.currentTimeMillis()));
            } catch (Exception e) {
                emitters.remove(emitter);
            }
        }
    }

    /**
     * Automatically deletes pending approval requests older than 24 hours every minute
     * and notifies connected clients so expired requests vanish in real time.
     */
    @Scheduled(fixedRate = 60_000)
    public void cleanupExpiredRequests() {
        int deleted = borrowRequestService.purgeExpiredPendingRequests();
        if (deleted > 0) {
            notifyClients();
        }
    }

    private User getAuthenticatedUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof User) {
            return (User) authentication.getPrincipal();
        }
        return null;
    }

    private boolean isAdmin(User user) {
        return user != null && user.getAuthorities().stream()
                .anyMatch(a -> "ADMIN".equals(a.getAuthority()));
    }

    @GetMapping("/stream")
    public SseEmitter streamRequests() {
        SseEmitter emitter = new SseEmitter(300_000L); // 5-minute timeout per connection
        emitters.add(emitter);

        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> emitters.remove(emitter));
        emitter.onError((e) -> emitters.remove(emitter));

        try {
            emitter.send(SseEmitter.event().name("INIT").data("connected"));
        } catch (IOException e) {
            emitters.remove(emitter);
        }

        return emitter;
    }

    @PostMapping("")
    public BorrowRequest createRequest(@RequestBody BorrowRequest request) {
        User user = getAuthenticatedUser();
        if (user != null && !isAdmin(user)) {
            if (user.getSourceEntityId() == null) {
                throw new ValidationException("Authenticated student profile could not be resolved.");
            }
            // Enforce student identity from authenticated session so students cannot impersonate others
            request.setStudentId(user.getSourceEntityId());
        }
        BorrowRequest created = borrowRequestService.createRequest(request);
        notifyClients();
        return created;
    }

    @GetMapping("")
    public List<BorrowRequest> getAllRequests(@RequestParam(value = "student-id", required = false) Integer studentId) {
        User user = getAuthenticatedUser();
        if (user != null && !isAdmin(user)) {
            if (user.getSourceEntityId() == null) {
                return List.of();
            }
            return borrowRequestService.getRequestsByStudentId(user.getSourceEntityId());
        }
        if (studentId != null) {
            return borrowRequestService.getRequestsByStudentId(studentId);
        }
        return borrowRequestService.getAllRequests();
    }

    @PostMapping("/{requestId}/approve")
    public BorrowRequest approveRequest(@PathVariable("requestId") String requestId) {
        BorrowRequest approved = borrowRequestService.approveRequest(requestId);
        notifyClients();
        return approved;
    }

    @PostMapping("/{requestId}/reject")
    public BorrowRequest rejectRequest(@PathVariable("requestId") String requestId,
                                       @RequestBody(required = false) Map<String, String> body) {
        String note = (body != null) ? body.get("note") : null;
        BorrowRequest rejected = borrowRequestService.rejectRequest(requestId, note);
        notifyClients();
        return rejected;
    }

    @PostMapping("/{requestId}/cancel")
    public BorrowRequest cancelRequest(@PathVariable("requestId") String requestId) {
        User user = getAuthenticatedUser();
        boolean admin = isAdmin(user);
        Integer studentId = user != null ? user.getSourceEntityId() : null;
        BorrowRequest cancelled = borrowRequestService.cancelRequest(requestId, studentId, admin);
        notifyClients();
        return cancelled;
    }
}

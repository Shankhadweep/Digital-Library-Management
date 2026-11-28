package com.example.minor_project1.controller;

import com.example.minor_project1.models.BorrowRequest;
import com.example.minor_project1.services.BorrowRequestService;
import org.springframework.beans.factory.annotation.Autowired;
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
        BorrowRequest created = borrowRequestService.createRequest(request);
        notifyClients();
        return created;
    }

    @GetMapping("")
    public List<BorrowRequest> getAllRequests(@RequestParam(value = "student-id", required = false) Integer studentId) {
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
        BorrowRequest cancelled = borrowRequestService.cancelRequest(requestId);
        notifyClients();
        return cancelled;
    }
}

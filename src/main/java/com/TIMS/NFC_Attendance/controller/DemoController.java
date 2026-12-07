package com.TIMS.NFC_Attendance.controller;

import com.TIMS.NFC_Attendance.model.Tap;
import com.TIMS.NFC_Attendance.service.AttendanceService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.time.Instant;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/demo/normal")
public class DemoController {

    public record NormalMarkRequest(@NotBlank String rollNumber) {}
    public record NormalMarkResponse(String status, String mode, String rollNumber, String uid,
            Instant markedAt, String message) {}

    private final AttendanceService service;

    public DemoController(AttendanceService service) {
        this.service = service;
    }

    /**
     * Intentionally flawed endpoint for the "normal tag mode" demo. The roll
     * number is taken from writable card data and trusted without checking the
     * immutable hardware UID.
     */
    @PostMapping("/mark")
    public NormalMarkResponse mark(@Valid @RequestBody NormalMarkRequest req) {
        Tap tap = service.recordCardDataTap(req.rollNumber());
        return new NormalMarkResponse("ACCEPTED", "NORMAL_TAG_INSECURE", tap.getStudentId(),
                tap.getUid(), tap.getTappedAt(),
                "INSECURE DEMO: attendance was accepted using only the roll number written in the "
                        + "card's writable data. No hardware UID was verified, so a rewritten card can "
                        + "mark a friend present. Use POST /api/attendance/mark for secure, UID-only attendance.");
    }
}

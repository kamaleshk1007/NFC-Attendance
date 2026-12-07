package com.TIMS.NFC_Attendance.controller;

import com.TIMS.NFC_Attendance.model.Tag;
import com.TIMS.NFC_Attendance.service.AttendanceService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/cards")
public class CardController {

    public record AuthorizeRequest(@NotBlank String uid, @NotBlank String rollNumber) {}
    public record AuthorizeResponse(String uid, String rollNumber, String message) {}

    private final AttendanceService service;

    public CardController(AttendanceService service) {
        this.service = service;
    }

    @PostMapping("/authorize")
    public AuthorizeResponse authorize(@Valid @RequestBody AuthorizeRequest req) {
        Tag tag = service.authorizeCard(req.uid(), req.rollNumber());
        return new AuthorizeResponse(tag.getUid(), tag.getStudentId(),
                "Card UID " + tag.getUid() + " is linked to roll number " + tag.getStudentId() + ".");
    }
}

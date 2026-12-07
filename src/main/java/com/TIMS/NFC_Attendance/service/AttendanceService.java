package com.TIMS.NFC_Attendance.service;

import com.TIMS.NFC_Attendance.model.Tag;
import com.TIMS.NFC_Attendance.model.Tap;
import com.TIMS.NFC_Attendance.repository.TagRepository;
import com.TIMS.NFC_Attendance.repository.TapRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AttendanceService {

    private final TagRepository tags;
    private final TapRepository taps;
    private final Duration duplicateWindow;

    public AttendanceService(TagRepository tags, TapRepository taps,
            @Value("${attendance.duplicate-window-seconds:60}") long windowSeconds) {
        this.tags = tags;
        this.taps = taps;
        this.duplicateWindow = Duration.ofSeconds(windowSeconds);
    }

    public static String normalizeUid(String raw) {
        return raw == null ? "" : raw.replaceAll("[^0-9A-Fa-f]", "").toUpperCase();
    }

    /**
     * Links a hardware card UID to a roll number. Re-authorizing the same pair is
     * idempotent, but a UID or roll number that is already linked elsewhere is
     * rejected so one card cannot silently replace another student's link.
     */
    @Transactional
    public Tag authorizeCard(String rawUid, String rollNumber) {
        String uid = normalizeUid(rawUid);
        String roll = normalizeRollNumber(rollNumber);
        if (uid.isEmpty()) {
            throw new IllegalArgumentException("uid must contain hexadecimal characters");
        }
        if (roll.isEmpty()) {
            throw new IllegalArgumentException("rollNumber must not be blank");
        }

        Optional<Tag> byUid = tags.findById(uid);
        if (byUid.isPresent()) {
            Tag existing = byUid.get();
            if (existing.getStudentId().equalsIgnoreCase(roll)) {
                return existing;
            }
            throw new CardAlreadyLinkedException("Card UID " + uid
                    + " is already linked to roll number " + existing.getStudentId()
                    + " and cannot be linked to " + roll + ".");
        }

        Optional<Tag> byRoll = tags.findByStudentIdIgnoreCase(roll);
        if (byRoll.isPresent()) {
            throw new CardAlreadyLinkedException("Roll number " + roll
                    + " is already linked to card UID " + byRoll.get().getUid() + ".");
        }

        try {
            return tags.saveAndFlush(new Tag(uid, roll));
        } catch (DataIntegrityViolationException e) {
            throw new CardAlreadyLinkedException("Card UID " + uid
                    + " or roll number " + roll + " was linked by another request.");
        }
    }

    @Transactional
    public Tag registerTag(String uid, String studentId) {
        return authorizeCard(uid, studentId);
    }

    /**
     * Secure path: the hardware UID is the only identity input. Attendance is
     * credited only to the student already linked to that UID.
     */
    @Transactional
    public Tap recordTap(String rawUid, Instant tappedAt) {
        String uid = normalizeUid(rawUid);
        Instant now = Instant.now();
        Instant when = tappedAt != null ? tappedAt : now;

        Optional<Tag> tag = tags.findById(uid);
        if (tag.isEmpty()) {
            return taps.save(new Tap(uid, null, when, now, Tap.Status.UNKNOWN));
        }

        String studentId = tag.get().getStudentId();
        boolean duplicate = taps.existsByUidAndStatusAndTappedAtAfter(
                uid, Tap.Status.ACCEPTED, when.minus(duplicateWindow));
        Tap.Status status = duplicate ? Tap.Status.DUPLICATE : Tap.Status.ACCEPTED;
        return taps.save(new Tap(uid, studentId, when, now, status));
    }

    /**
     * Deliberately insecure demo path. It trusts the roll number supplied from
     * the card's writable data and never checks the hardware UID.
     */
    @Transactional
    public Tap recordCardDataTap(String rollNumber) {
        String roll = normalizeRollNumber(rollNumber);
        if (roll.isEmpty()) {
            throw new IllegalArgumentException("rollNumber must not be blank");
        }

        Instant now = Instant.now();
        String uid = tags.findByStudentIdIgnoreCase(roll)
                .map(Tag::getUid)
                .orElse("CARD-DATA");
        return taps.save(new Tap(uid, roll, now, now, Tap.Status.ACCEPTED, Tap.Source.CARD_DATA));
    }

    @Transactional(readOnly = true)
    public List<Tap> recent() {
        return taps.findTop20ByOrderByIdDesc();
    }

    private static String normalizeRollNumber(String raw) {
        return raw == null ? "" : raw.trim();
    }
}

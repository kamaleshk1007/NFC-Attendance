package com.TIMS.NFC_Attendance.repository;

import com.TIMS.NFC_Attendance.model.Tag;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TagRepository extends JpaRepository<Tag, String> {

    Optional<Tag> findByStudentIdIgnoreCase(String studentId);
}

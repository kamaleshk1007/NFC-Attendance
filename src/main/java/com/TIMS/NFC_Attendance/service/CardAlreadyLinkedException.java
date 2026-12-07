package com.TIMS.NFC_Attendance.service;

public class CardAlreadyLinkedException extends RuntimeException {

    public CardAlreadyLinkedException(String message) {
        super(message);
    }
}

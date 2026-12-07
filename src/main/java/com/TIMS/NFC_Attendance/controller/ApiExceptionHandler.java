package com.TIMS.NFC_Attendance.controller;

import com.TIMS.NFC_Attendance.service.CardAlreadyLinkedException;
import org.springframework.http.HttpStatus;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class ApiExceptionHandler {

    public record ApiError(String error, String message) {}

    @ExceptionHandler(CardAlreadyLinkedException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public ApiError cardConflict(CardAlreadyLinkedException e) {
        return new ApiError("CARD_ALREADY_LINKED", e.getMessage());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ApiError badRequest(IllegalArgumentException e) {
        return new ApiError("BAD_REQUEST", e.getMessage());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ApiError invalidRequest(MethodArgumentNotValidException e) {
        FieldError first = e.getBindingResult().getFieldErrors().stream().findFirst().orElse(null);
        String message = first == null
                ? "Request body is invalid."
                : first.getField() + " " + first.getDefaultMessage();
        return new ApiError("VALIDATION_FAILED", message);
    }
}

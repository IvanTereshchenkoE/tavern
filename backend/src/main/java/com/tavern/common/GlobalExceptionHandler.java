package com.tavern.common;

import com.fasterxml.jackson.databind.JsonMappingException;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(PathValidationException.class)
    public ResponseEntity<ApiErrorResponse> handlePathValidation(PathValidationException ex) {
        return ResponseEntity.badRequest()
            .body(new ApiErrorResponse("validation_error", ex.getMessage(), ex.getField()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorResponse> handleMethodArgumentNotValid(MethodArgumentNotValidException ex) {
        FieldError fieldError = ex.getBindingResult().getFieldErrors().stream().findFirst().orElse(null);
        String field = fieldError != null ? toSnakeCase(fieldError.getField()) : null;
        String message = fieldError != null && fieldError.getDefaultMessage() != null
            ? fieldError.getDefaultMessage()
            : "Некорректные параметры запроса.";
        return ResponseEntity.badRequest()
            .body(new ApiErrorResponse("validation_error", message, field));
    }

    @ExceptionHandler(HandlerMethodValidationException.class)
    public ResponseEntity<ApiErrorResponse> handleHandlerMethodValidation(HandlerMethodValidationException ex) {
        return ResponseEntity.badRequest()
            .body(new ApiErrorResponse("validation_error", "Некорректные параметры запроса."));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ApiErrorResponse> handleConstraintViolation(ConstraintViolationException ex) {
        ConstraintViolation<?> violation = ex.getConstraintViolations().stream().findFirst().orElse(null);
        String field = null;
        String message = "Некорректные параметры запроса.";
        if (violation != null) {
            String path = violation.getPropertyPath().toString();
            int lastDot = path.lastIndexOf('.');
            field = toSnakeCase(lastDot >= 0 ? path.substring(lastDot + 1) : path);
            if (violation.getMessage() != null && !violation.getMessage().isBlank()) {
                message = violation.getMessage();
            }
        }
        return ResponseEntity.badRequest()
            .body(new ApiErrorResponse("validation_error", message, field));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiErrorResponse> handleHttpMessageNotReadable(HttpMessageNotReadableException ex) {
        String field = extractJsonField(ex.getCause());
        return ResponseEntity.badRequest()
            .body(new ApiErrorResponse("validation_error", "Некорректный формат JSON или тип поля.", field));
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ApiErrorResponse> handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
        String field = toSnakeCase(ex.getName());
        return ResponseEntity.badRequest()
            .body(new ApiErrorResponse("validation_error", "Некорректный параметр запроса.", field));
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<ApiErrorResponse> handleMissingParameter(MissingServletRequestParameterException ex) {
        String field = toSnakeCase(ex.getParameterName());
        return ResponseEntity.badRequest()
            .body(new ApiErrorResponse("validation_error", "Отсутствует обязательный параметр запроса.", field));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleNoResourceFound(NoResourceFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
            .body(new ApiErrorResponse("not_found", "Ресурс не найден."));
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ApiErrorResponse> handleMethodNotSupported(HttpRequestMethodNotSupportedException ex) {
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
            .body(new ApiErrorResponse("method_not_allowed", "Метод не поддерживается."));
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<ApiErrorResponse> handleMediaTypeNotSupported(HttpMediaTypeNotSupportedException ex) {
        return ResponseEntity.status(HttpStatus.UNSUPPORTED_MEDIA_TYPE)
            .body(new ApiErrorResponse("unsupported_media_type", "Неподдерживаемый тип содержимого."));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorResponse> handleUnexpected(Exception ex) {
        log.error("Unhandled exception", ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
            .body(new ApiErrorResponse("internal_error", "Внутренняя ошибка сервера."));
    }

    private static String extractJsonField(Throwable cause) {
        Throwable current = cause;
        while (current != null) {
            if (current instanceof JsonMappingException mappingEx) {
                List<JsonMappingException.Reference> path = mappingEx.getPath();
                if (!path.isEmpty()) {
                    for (int i = path.size() - 1; i >= 0; i--) {
                        String fieldName = path.get(i).getFieldName();
                        if (fieldName != null && !fieldName.isBlank()) {
                            return fieldName;
                        }
                    }
                }
            }
            current = current.getCause();
        }
        return null;
    }

    private static String toSnakeCase(String input) {
        if (input == null || input.isBlank()) {
            return null;
        }
        StringBuilder sb = new StringBuilder(input.length() + 4);
        for (int i = 0; i < input.length(); i++) {
            char c = input.charAt(i);
            if (Character.isUpperCase(c)) {
                if (i > 0) {
                    sb.append('_');
                }
                sb.append(Character.toLowerCase(c));
            } else {
                sb.append(c);
            }
        }
        return sb.toString();
    }
}

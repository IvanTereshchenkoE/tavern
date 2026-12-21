package com.tavern.idempotency;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Documented
@Constraint(validatedBy = IdempotencyKeyValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidIdempotencyKey {

    String message() default "Поле idempotency_key должно быть непустой строкой длиной от 1 до 128 символов без пробелов по краям.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}

package com.kacollection.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;

import com.kacollection.controller.EmailService;
import com.kacollection.controller.JwtService;
import com.kacollection.repository.CatalogRepository;
import com.kacollection.repository.OrderRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

class NullSafetyTest {
    @Test
    void missingProductRequestReturnsBadRequest() {
        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> storeService().createProduct(null));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
    }

    @Test
    void missingProductUpdateBodyReturnsBadRequest() {
        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> storeService().updateProduct("prod-1", null));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
    }

    @Test
    void nullProductInsertFailsExplicitly() {
        CatalogRepository repository = new CatalogRepository(mock(JdbcTemplate.class));

        assertThrows(IllegalArgumentException.class, () -> repository.insert(null));
    }

    @Test
    void contactSubmissionWithoutRecipientDoesNotThrow() {
        EmailService emailService = new EmailService(mock(JavaMailSender.class));

        EmailService.SendResult result = emailService.contactSubmission(
                (String) null, "subject", "name", null, "message");

        assertFalse(result.sent());
        assertEquals("No shop email.", result.detail());
    }

    private static StoreService storeService() {
        return new StoreService(
                mock(CatalogRepository.class),
                mock(OrderRepository.class),
                "",
                "",
                mock(JwtService.class),
                new EmailService(mock(JavaMailSender.class)),
                "",
                true,
                false);
    }
}

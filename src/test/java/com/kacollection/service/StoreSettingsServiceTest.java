package com.kacollection.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import com.kacollection.repository.StoreSettingsRepository;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class StoreSettingsServiceTest {
    private final StoreSettingsRepository repository = mock(StoreSettingsRepository.class);
    private final StoreSettingsService service = new StoreSettingsService(repository);

    @Test
    void normalizesAndSavesRwandaWhatsAppNumber() {
        assertEquals("+250790240654", service.updateOrderWhatsAppNumber("0790 240 654"));

        verify(repository).saveOrderWhatsAppNumber("+250790240654");
    }

    @Test
    void rejectsInvalidWhatsAppNumberWithoutSaving() {
        assertThrows(ResponseStatusException.class,
                () -> service.updateOrderWhatsAppNumber("+123456789"));
    }
}

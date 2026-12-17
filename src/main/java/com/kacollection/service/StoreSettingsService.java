package com.kacollection.service;

import com.kacollection.repository.StoreSettingsRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class StoreSettingsService {
    private static final java.util.regex.Pattern RW_PHONE_PATTERN =
            java.util.regex.Pattern.compile("^(?:\\+250|0)\\d{9}$");

    private final StoreSettingsRepository settings;

    public StoreSettingsService(StoreSettingsRepository settings) {
        this.settings = settings;
    }

    public String getOrderWhatsAppNumber() {
        return settings.findOrderWhatsAppNumber();
    }

    public String updateOrderWhatsAppNumber(String rawPhoneNumber) {
        if (rawPhoneNumber == null) {
            throw invalidPhoneNumber();
        }
        String phoneNumber = rawPhoneNumber.trim().replaceAll("[\\s\\-()]", "");
        if (phoneNumber.startsWith("0")) {
            phoneNumber = "+250" + phoneNumber.substring(1);
        }
        if (!RW_PHONE_PATTERN.matcher(phoneNumber).matches()) {
            throw invalidPhoneNumber();
        }
        settings.saveOrderWhatsAppNumber(phoneNumber);
        return phoneNumber;
    }

    private static ResponseStatusException invalidPhoneNumber() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Enter a valid Rwanda WhatsApp number, for example +250788123456.");
    }
}

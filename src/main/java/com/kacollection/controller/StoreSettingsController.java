package com.kacollection.controller;

import com.kacollection.service.StoreSettingsService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class StoreSettingsController {
    public record WhatsAppNumberResponse(String phoneNumber) {
    }

    public record UpdateWhatsAppNumberRequest(
            @NotBlank @Size(max = 20) String phoneNumber) {
    }

    private final StoreSettingsService settings;

    public StoreSettingsController(StoreSettingsService settings) {
        this.settings = settings;
    }

    @GetMapping("/api/storefront/order-whatsapp")
    public WhatsAppNumberResponse getStorefrontOrderWhatsAppNumber() {
        return new WhatsAppNumberResponse(settings.getOrderWhatsAppNumber());
    }

    @GetMapping("/api/admin/settings/order-whatsapp")
    public WhatsAppNumberResponse getAdminOrderWhatsAppNumber() {
        return new WhatsAppNumberResponse(settings.getOrderWhatsAppNumber());
    }

    @PutMapping("/api/admin/settings/order-whatsapp")
    public WhatsAppNumberResponse updateOrderWhatsAppNumber(
            @Valid @RequestBody UpdateWhatsAppNumberRequest request) {
        return new WhatsAppNumberResponse(settings.updateOrderWhatsAppNumber(request.phoneNumber()));
    }
}

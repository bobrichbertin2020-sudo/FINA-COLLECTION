package com.kacollection.repository;

import java.util.List;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class StoreSettingsRepository {
    private static final String ORDER_WHATSAPP_NUMBER_KEY = "order_whatsapp_number";

    private final JdbcTemplate jdbc;

    public StoreSettingsRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public String findOrderWhatsAppNumber() {
        List<String> values = jdbc.query(
                "SELECT setting_value FROM store_settings WHERE setting_key = ?",
                (row, index) -> row.getString("setting_value"),
                ORDER_WHATSAPP_NUMBER_KEY);
        return values.isEmpty() ? "" : values.get(0);
    }

    public void saveOrderWhatsAppNumber(String phoneNumber) {
        jdbc.update("""
                INSERT INTO store_settings (setting_key, setting_value, updated_at)
                VALUES (?, ?, NOW())
                ON CONFLICT (setting_key) DO UPDATE
                SET setting_value = EXCLUDED.setting_value, updated_at = NOW()
                """, ORDER_WHATSAPP_NUMBER_KEY, phoneNumber);
    }
}

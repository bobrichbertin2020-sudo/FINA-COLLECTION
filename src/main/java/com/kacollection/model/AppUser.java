package com.kacollection.model;

import java.time.LocalDateTime;

public record AppUser(
        Integer id,
        String username,
        String contactNumber,
        String emailAddress,
        LocalDateTime createdAt,
        String role) {
    public AppUser(Integer id, String username, String contactNumber, String emailAddress,
            LocalDateTime createdAt) {
        this(id, username, contactNumber, emailAddress, createdAt, "buyer");
    }
}

package com.kacollection.model;

import java.math.BigDecimal;
import java.time.LocalDate;

public record Order(
        String id,
        Integer userId,
        String productId,
        String productName,
        String category,
        String address,
        BigDecimal amountPaid,
        BigDecimal costPrice,
        boolean costBasisKnown,
        String status,
        LocalDate date,
        String buyerName,
        String buyerPhone,
        String buyerEmail,
        Integer quantity,
        String size,
        String color,
        BigDecimal unitPrice) {
}

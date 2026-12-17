package com.kacollection.model;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record Product(
        String id,
        String name,
        String category,
        BigDecimal price,
        BigDecimal discountPrice,
        BigDecimal buyingPrice,
        String image,
        java.util.List<String> images,
        String description,
        Integer score,
        Integer stock,
        List<String> sizes,
        List<String> colors,
        LocalDateTime createdAt) {
}

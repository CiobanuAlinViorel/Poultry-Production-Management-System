package com.ppms.hatchery.dtos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;

public record HatcheryRequest(
        @NotBlank String code,
        String name,
        String address,
        String county,
        @PositiveOrZero Integer weeklySetCapacity,
        Boolean active
) {
}

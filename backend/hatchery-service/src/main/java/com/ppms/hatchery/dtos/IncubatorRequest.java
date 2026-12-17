package com.ppms.hatchery.dtos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;

import java.util.UUID;

/** {@code hatcheryId} is optional: the hatchery in the URL is authoritative. */
public record IncubatorRequest(
        UUID hatcheryId,
        @NotBlank String code,
        @NotBlank String type,
        String manufacturer,
        String model,
        @PositiveOrZero Integer capacityEggs,
        String status
) {
}

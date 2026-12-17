package com.ppms.hatchery.dtos;

import java.time.Instant;
import java.util.UUID;

/** Hatchery with its situation: incubators, eggs in store / in incubation and chicks available. */
public record HatcheryResponse(
        UUID id,
        String code,
        String name,
        String address,
        String county,
        boolean active,
        Integer weeklySetCapacity,
        Instant createdAt,
        Instant updatedAt,
        int incubatorCount,
        long totalEggCapacity,
        long eggsInStore,
        int activeIncubations,
        long eggsInIncubation,
        long chicksAvailable
) {
}

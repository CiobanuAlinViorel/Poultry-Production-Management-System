package com.ppms.parentflock.dtos;

import java.time.Instant;
import java.util.UUID;

/** Breeder site with its situation: active houses, active flocks (birds placed / alive) and eggs laid in the last 7 days. */
public record BreederSiteResponse(
        UUID id,
        String code,
        String name,
        String address,
        String county,
        boolean active,
        int capacityHouses,
        Instant createdAt,
        Instant updatedAt,
        int houseCount,
        long totalCapacity,
        int activeFlocks,
        long birdsPlaced,
        long liveBirds,
        long eggsLast7Days
) {
}

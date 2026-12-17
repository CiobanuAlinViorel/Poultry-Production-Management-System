package com.ppms.slaughterhouse.dtos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

import java.time.Instant;
import java.util.UUID;

public class CoreDtos {

    public record SlaughterhouseRequest(@NotBlank String code, String name, String address, String county,
                                        @PositiveOrZero Integer dailyCapacityBirds, Boolean active) {
    }

    /** Slaughterhouse with its situation: active lines (count, total speed) and open sessions (planned / in progress). */
    public record SlaughterhouseResponse(UUID id, String code, String name, String address, String county, boolean active,
                                         Integer dailyCapacityBirds, Instant createdAt, Instant updatedAt,
                                         int lineCount, long lineSpeedBph, int openSessions, long birdsPlannedOpen) {
    }

    /** {@code slaughterhouseId} is optional: the slaughterhouse in the URL is authoritative. */
    public record LineRequest(UUID slaughterhouseId, @NotBlank String code, String name, @PositiveOrZero Integer speedBph) {
    }

    public record SlaughterSessionRequest(@NotNull UUID slaughterhouseId, UUID lineId, @NotBlank String sessionCode, Instant startedAt, Instant expectedEndAt, Integer birdsPlanned) {
    }

    public record CustomerRequest(@NotBlank String code, String name, String vatNo, String address) {
    }

    public record SalesOrderRequest(@NotBlank String orderNo, @NotNull UUID customerId, Instant orderDate, Instant requestedDate) {
    }

    public record DispatchOrderRequest(@NotBlank String orderNo, UUID salesOrderId, @NotNull UUID customerId, Instant dispatchDate, Integer quantity) {
    }
}

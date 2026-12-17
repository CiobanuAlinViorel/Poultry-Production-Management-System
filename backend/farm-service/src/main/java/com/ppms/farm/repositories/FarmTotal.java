package com.ppms.farm.repositories;

import java.util.UUID;

/** Projection of a per-farm aggregate ({@code select l.farmId as farmId, sum(...) as total ... group by l.farmId}). */
public interface FarmTotal {
    UUID getFarmId();

    Long getTotal();
}

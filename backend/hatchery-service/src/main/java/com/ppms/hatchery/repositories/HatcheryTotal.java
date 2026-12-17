package com.ppms.hatchery.repositories;

import java.util.UUID;

/** Projection of a per-hatchery aggregate: number of rows and the summed quantity. */
public interface HatcheryTotal {
    UUID getSiteId();

    Long getItems();

    Long getTotal();
}

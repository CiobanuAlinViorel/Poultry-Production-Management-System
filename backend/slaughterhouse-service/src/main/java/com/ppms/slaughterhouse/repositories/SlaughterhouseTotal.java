package com.ppms.slaughterhouse.repositories;

import java.util.UUID;

/** Projection of a per-slaughterhouse aggregate: number of rows and the summed quantity. */
public interface SlaughterhouseTotal {
    UUID getSiteId();

    Long getItems();

    Long getTotal();
}

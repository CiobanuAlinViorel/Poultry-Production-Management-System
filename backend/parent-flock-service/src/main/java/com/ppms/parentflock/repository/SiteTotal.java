package com.ppms.parentflock.repository;

import java.util.UUID;

/** Projection of a per-site aggregate ({@code select f.siteId as siteId, sum(...) as total ... group by f.siteId}). */
public interface SiteTotal {
    UUID getSiteId();

    Long getTotal();
}

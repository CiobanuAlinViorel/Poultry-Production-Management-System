package com.ppms.hatchery.repositories;

import com.ppms.hatchery.domain.ChickBatch;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ChickBatchRepository extends JpaRepository<ChickBatch, UUID> {
    List<ChickBatch> findByHatcheryId(UUID hatcheryId);

    @Query("select c.hatcheryId as siteId, count(c) as items, sum(c.qtyAvailable) as total from ChickBatch c where c.status = :status group by c.hatcheryId")
    List<HatcheryTotal> availableByHatchery(@Param("status") ChickBatch.Status status);
}

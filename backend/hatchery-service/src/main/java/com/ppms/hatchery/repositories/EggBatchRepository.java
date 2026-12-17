package com.ppms.hatchery.repositories;

import com.ppms.hatchery.domain.EggBatch;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface EggBatchRepository extends JpaRepository<EggBatch, UUID> {
    List<EggBatch> findByHatcheryId(UUID hatcheryId);
    boolean existsByBatchCodeIgnoreCase(String batchCode);

    @Query("select e.hatcheryId as siteId, count(e) as items, sum(e.qtyAvailable) as total from EggBatch e where e.status in :statuses group by e.hatcheryId")
    List<HatcheryTotal> availableByHatchery(@Param("statuses") Collection<EggBatch.Status> statuses);
}

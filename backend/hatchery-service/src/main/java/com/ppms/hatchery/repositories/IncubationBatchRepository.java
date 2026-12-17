package com.ppms.hatchery.repositories;

import com.ppms.hatchery.domain.IncubationBatch;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface IncubationBatchRepository extends JpaRepository<IncubationBatch, UUID> {
    List<IncubationBatch> findByHatcheryId(UUID hatcheryId);

    @Query("select b.hatcheryId as siteId, count(b) as items, sum(b.qtySet) as total from IncubationBatch b where b.status in :statuses group by b.hatcheryId")
    List<HatcheryTotal> inProgressByHatchery(@Param("statuses") Collection<IncubationBatch.Status> statuses);
}

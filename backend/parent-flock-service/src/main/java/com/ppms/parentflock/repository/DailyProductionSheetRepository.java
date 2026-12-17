package com.ppms.parentflock.repository;

import com.ppms.parentflock.domain.DailyProductionSheet;
import com.ppms.parentflock.domain.Flock;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Repository
public interface DailyProductionSheetRepository extends JpaRepository<DailyProductionSheet, UUID> {
    List<DailyProductionSheet> findByFlockIdOrderByDateDesc(UUID flockId);

    @Query("select f.siteId as siteId, sum(s.mortality) as total from DailyProductionSheet s, Flock f where s.flockId = f.id and f.status = :status group by f.siteId")
    List<SiteTotal> mortalityBySite(@Param("status") Flock.FlockStatus status);

    @Query("select f.siteId as siteId, sum(s.eggsTotal) as total from DailyProductionSheet s, Flock f where s.flockId = f.id and s.date >= :since group by f.siteId")
    List<SiteTotal> eggsBySiteSince(@Param("since") LocalDate since);
}

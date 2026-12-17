package com.ppms.slaughterhouse.repositories;

import com.ppms.slaughterhouse.domain.Line;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface LineRepository extends JpaRepository<Line, UUID> {
    List<Line> findBySlaughterhouseId(UUID slaughterhouseId);

    boolean existsBySlaughterhouseIdAndCodeIgnoreCase(UUID slaughterhouseId, String code);

    @Query("select l.slaughterhouseId as siteId, count(l) as items, sum(l.speedBph) as total from Line l where l.active = true group by l.slaughterhouseId")
    List<SlaughterhouseTotal> activeLinesBySite();
}

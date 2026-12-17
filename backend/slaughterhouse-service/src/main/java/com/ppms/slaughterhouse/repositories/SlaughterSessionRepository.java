package com.ppms.slaughterhouse.repositories;

import com.ppms.slaughterhouse.domain.SlaughterSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface SlaughterSessionRepository extends JpaRepository<SlaughterSession, UUID> {
    List<SlaughterSession> findBySlaughterhouseId(UUID slaughterhouseId);
    boolean existsBySessionCodeIgnoreCase(String sessionCode);

    @Query("select s.slaughterhouseId as siteId, count(s) as items, sum(s.birdsPlanned) as total from SlaughterSession s where s.status in :statuses group by s.slaughterhouseId")
    List<SlaughterhouseTotal> sessionsBySite(@Param("statuses") Collection<SlaughterSession.Status> statuses);
}

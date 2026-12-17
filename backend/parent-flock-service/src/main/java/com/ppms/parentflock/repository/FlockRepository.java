package com.ppms.parentflock.repository;

import com.ppms.parentflock.domain.Flock;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface FlockRepository extends JpaRepository<Flock, UUID> {
    List<Flock> findBySiteId(UUID siteId);

    List<Flock> findBySiteIdIn(Collection<UUID> siteIds);

    List<Flock> findBySiteIdAndHouseId(UUID siteId, UUID houseId);

    boolean existsByHouseIdAndStatus(UUID houseId, Flock.FlockStatus status);

    @Query("select f.siteId as siteId, count(f) as flocks, sum(f.femaleCount + f.maleCount) as birds from Flock f where f.status = :status group by f.siteId")
    List<FlockStats> flockStats(@Param("status") Flock.FlockStatus status);

    interface FlockStats {
        UUID getSiteId();

        Long getFlocks();

        Long getBirds();
    }
}

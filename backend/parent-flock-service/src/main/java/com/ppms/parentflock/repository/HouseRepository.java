package com.ppms.parentflock.repository;

import com.ppms.parentflock.domain.House;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface HouseRepository extends JpaRepository<House, UUID> {
    List<House> findBySiteId(UUID siteId);

    @Query("select h.siteId as siteId, count(h) as houses, sum(h.capacity) as capacity from House h where h.active = true group by h.siteId")
    List<HouseStats> activeHouseStats();

    interface HouseStats {
        UUID getSiteId();

        Long getHouses();

        Long getCapacity();
    }
}

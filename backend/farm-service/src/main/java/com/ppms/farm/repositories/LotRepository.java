package com.ppms.farm.repositories;
import com.ppms.farm.domain.Lot;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.*;
public interface LotRepository extends JpaRepository<Lot, UUID> {
    List<Lot> findAllByFarmIdOrderByArrivalDateDesc(UUID farmId);
    boolean existsByHouseIdAndStatus(UUID houseId, Lot.Status status);
    Optional<Lot> findFirstByHouseIdAndStatusOrderByClosedAtDesc(UUID houseId, Lot.Status status);

    @Query("select l.farmId as farmId, count(l) as lots, sum(l.femaleCount + l.maleCount) as birds from Lot l where l.status = :status group by l.farmId")
    List<LotStats> lotStats(@Param("status") Lot.Status status);

    interface LotStats { UUID getFarmId(); Long getLots(); Long getBirds(); }
}

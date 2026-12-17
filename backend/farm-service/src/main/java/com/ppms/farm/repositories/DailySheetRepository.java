package com.ppms.farm.repositories;
import com.ppms.farm.domain.DailySheet;
import com.ppms.farm.domain.Lot;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDate;
import java.util.*;
public interface DailySheetRepository extends JpaRepository<DailySheet, UUID> {
    List<DailySheet> findAllByLotIdOrderByDateDesc(UUID lotId); boolean existsByLotIdAndDate(UUID lotId, LocalDate date);

    @Query("select l.farmId as farmId, sum(d.mortality) as total from DailySheet d, Lot l where d.lotId = l.id and l.status = :status group by l.farmId")
    List<FarmTotal> mortalityByFarm(@Param("status") Lot.Status status);
}

package com.ppms.farm.repositories;
import com.ppms.farm.domain.FarmDelivery;
import com.ppms.farm.domain.Lot;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.*;
public interface FarmDeliveryRepository extends JpaRepository<FarmDelivery, UUID> {
    List<FarmDelivery> findAllByLotIdOrderByDispatchDateDesc(UUID lotId);

    @Query("select l.farmId as farmId, sum(d.quantity) as total from FarmDelivery d, Lot l where d.lotId = l.id and l.status = :status group by l.farmId")
    List<FarmTotal> deliveredByFarm(@Param("status") Lot.Status status);
}

package com.ppms.farm.repositories;
import com.ppms.farm.domain.House;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.math.BigDecimal;
import java.util.*;
public interface HouseRepository extends JpaRepository<House, UUID> {
    List<House> findAllByFarmIdOrderByCode(UUID farmId); boolean existsByFarmIdAndCodeIgnoreCase(UUID farmId, String code);

    @Query("select h.farmId as farmId, count(h) as houses, sum(h.capacity) as capacity, sum(h.areaM2) as area from House h where h.active = true group by h.farmId")
    List<HouseStats> activeHouseStats();

    interface HouseStats { UUID getFarmId(); Long getHouses(); Long getCapacity(); BigDecimal getArea(); }
}

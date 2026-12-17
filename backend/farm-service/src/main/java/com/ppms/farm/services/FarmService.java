package com.ppms.farm.services;
import com.ppms.farm.domain.Farm;
import com.ppms.farm.domain.Lot;
import com.ppms.farm.dtos.CoreDtos.*;
import com.ppms.farm.repositories.*;
import com.ppms.shared.domain.ScopeType;
import com.ppms.shared.events.DomainEvent;
import com.ppms.shared.events.OutboxPublisher;
import com.ppms.shared.events.SiteDirectoryPayload;
import com.ppms.shared.events.Topics;
import com.ppms.shared.security.Permissions;
import com.ppms.shared.security.ScopeGuard;
import com.ppms.shared.security.SiteFilter;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service @RequiredArgsConstructor @Transactional(readOnly=true)
public class FarmService {
 private final FarmRepository repository;
 private final HouseRepository houses;
 private final LotRepository lots;
 private final DailySheetRepository sheets;
 private final FarmDeliveryRepository deliveries;
 private final OutboxPublisher outboxPublisher;
 private final ScopeGuard scope;

 @Transactional public FarmResponse create(FarmRequest r){
  if(repository.existsByCodeIgnoreCase(r.code().trim())) throw new ResponseStatusException(HttpStatus.CONFLICT,"Farm code already exists");
  Farm x=new Farm(); apply(x,r); x.setActive(r.active()==null||r.active());
  Farm saved = repository.save(x);
  publishDirectory(saved);
  return CoreMapper.farm(saved, FarmStats.EMPTY);
 }
 @Transactional public FarmResponse update(UUID id, FarmRequest r){
  Farm x=require(id);
  if(!x.getCode().equalsIgnoreCase(r.code().trim()) && repository.existsByCodeIgnoreCase(r.code().trim())) throw new ResponseStatusException(HttpStatus.CONFLICT,"Farm code already exists");
  apply(x,r); if(r.active()!=null) x.setActive(r.active());
  Farm saved = repository.save(x);
  publishDirectory(saved);
  return CoreMapper.farm(saved, stats().getOrDefault(id, FarmStats.EMPTY));
 }
 public FarmResponse get(UUID id){return CoreMapper.farm(require(id), stats().getOrDefault(id, FarmStats.EMPTY));}
 /** Farms the caller may see (all for global roles, otherwise only the farms of their FARM-scoped roles). */
 public List<FarmResponse> list(){
  SiteFilter visible = scope.sites(Permissions.FARM_SITE_READ, ScopeType.FARM);
  Map<UUID, FarmStats> stats = stats();
  return repository.findAll(Sort.by("name")).stream().filter(f -> visible.allows(f.getId()))
    .map(f -> CoreMapper.farm(f, stats.getOrDefault(f.getId(), FarmStats.EMPTY))).toList();
 }
 public Farm require(UUID id){return repository.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Farm not found"));}

 private static void apply(Farm x, FarmRequest r){x.setCode(r.code().trim()); x.setName(r.name().trim()); x.setAddress(blankToNull(r.address())); x.setCounty(blankToNull(r.county()));}
 private static String blankToNull(String s){return s==null||s.isBlank()?null:s.trim();}

 private void publishDirectory(Farm saved){
  outboxPublisher.publish(Topics.SITE_DIRECTORY, new DomainEvent<>(UUID.randomUUID(), "site.directory.upserted", 1, "SiteDirectory", saved.getId(), saved.getId(), null,
          new SiteDirectoryPayload(saved.getId(), "FARM", saved.getCode(), saved.getName(), saved.getAddress(), saved.getCounty(), saved.isActive(), "farm-service", Instant.now())));
 }

 private Map<UUID, FarmStats> stats(){
  Map<UUID, HouseRepository.HouseStats> h = houses.activeHouseStats().stream().collect(Collectors.toMap(HouseRepository.HouseStats::getFarmId, Function.identity()));
  Map<UUID, LotRepository.LotStats> l = lots.lotStats(Lot.Status.ACTIVE).stream().collect(Collectors.toMap(LotRepository.LotStats::getFarmId, Function.identity()));
  Map<UUID, Long> dead = totals(sheets.mortalityByFarm(Lot.Status.ACTIVE));
  Map<UUID, Long> gone = totals(deliveries.deliveredByFarm(Lot.Status.ACTIVE));
  Set<UUID> ids = new HashSet<>(h.keySet()); ids.addAll(l.keySet());
  Map<UUID, FarmStats> out = new HashMap<>();
  for (UUID id : ids) {
   var hs = h.get(id); var ls = l.get(id);
   long placed = ls == null ? 0 : nz(ls.getBirds());
   out.put(id, new FarmStats(hs == null ? 0 : nz(hs.getHouses()).intValue(), hs == null ? 0 : nz(hs.getCapacity()),
     hs == null || hs.getArea() == null ? BigDecimal.ZERO : hs.getArea(), ls == null ? 0 : nz(ls.getLots()).intValue(),
     placed, Math.max(0, placed - dead.getOrDefault(id, 0L) - gone.getOrDefault(id, 0L))));
  }
  return out;
 }
 private static Map<UUID, Long> totals(List<FarmTotal> rows){return rows.stream().collect(Collectors.toMap(FarmTotal::getFarmId, t -> nz(t.getTotal())));}
 private static Long nz(Long v){return v == null ? 0L : v;}

 record FarmStats(int houseCount, long totalCapacity, BigDecimal totalAreaM2, int activeLots, long birdsPlaced, long liveBirds) {
  static final FarmStats EMPTY = new FarmStats(0, 0, BigDecimal.ZERO, 0, 0, 0);
 }
}

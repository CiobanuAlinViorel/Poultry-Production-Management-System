package com.ppms.hatchery.services;

import com.ppms.hatchery.domain.*;
import com.ppms.hatchery.dtos.*;
import com.ppms.hatchery.repositories.*;
import com.ppms.shared.domain.ScopeType;
import com.ppms.shared.events.DomainEvent;
import com.ppms.shared.events.OutboxPublisher;
import com.ppms.shared.events.SiteDirectoryPayload;
import com.ppms.shared.events.Topics;
import com.ppms.shared.exception.ValidationException;
import com.ppms.shared.security.Permissions;
import com.ppms.shared.security.ScopeGuard;
import com.ppms.shared.security.SiteFilter;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional
public class HatcheryCoreService {

    private final HatcheryRepository hatcheryRepository;
    private final IncubatorRepository incubatorRepository;
    private final EggBatchRepository eggBatchRepository;
    private final IncubationBatchRepository incubationBatchRepository;
    private final ChickBatchRepository chickBatchRepository;
    private final OutboxPublisher outboxPublisher;
    private final ScopeGuard scope;

    public HatcheryResponse createHatchery(HatcheryRequest request) {
        Hatchery h = new Hatchery();
        h.setId(UUID.randomUUID());
        apply(h, request);
        h.setActive(request.active() == null || request.active());
        h.setCreatedAt(Instant.now());
        h.setUpdatedAt(Instant.now());
        Hatchery saved = hatcheryRepository.save(h);
        publishDirectory(saved);
        return toResponse(saved, Stats.load(this));
    }

    public HatcheryResponse updateHatchery(UUID id, HatcheryRequest request) {
        Hatchery h = requireHatchery(id);
        apply(h, request);
        if (request.active() != null) {
            h.setActive(request.active());
        }
        Hatchery saved = hatcheryRepository.save(h);
        publishDirectory(saved);
        return toResponse(saved, Stats.load(this));
    }

    @Transactional(readOnly = true)
    public HatcheryResponse getHatchery(UUID id) {
        return toResponse(requireHatchery(id), Stats.load(this));
    }

    /** Hatcheries the caller may see (all for global roles, otherwise those of their HATCHERY-scoped roles). */
    @Transactional(readOnly = true)
    public List<HatcheryResponse> listHatcheries() {
        SiteFilter visible = scope.sites(Permissions.HATCHERY_SITE_READ, ScopeType.HATCHERY);
        Stats stats = Stats.load(this);
        return hatcheryRepository.findAll(Sort.by("name")).stream()
                .filter(h -> visible.allows(h.getId()))
                .map(h -> toResponse(h, stats))
                .toList();
    }

    public Incubator createIncubator(UUID hatcheryId, IncubatorRequest request) {
        requireHatchery(hatcheryId);
        String code = request.code().trim();
        if (incubatorRepository.existsByHatcheryIdAndCodeIgnoreCase(hatcheryId, code)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Incubator code already exists in this hatchery");
        }
        Incubator i = new Incubator();
        i.setId(UUID.randomUUID());
        i.setHatcheryId(hatcheryId);
        i.setCode(code);
        i.setType(parse(Incubator.Type.class, request.type(), "type"));
        i.setManufacturer(request.manufacturer());
        i.setModel(request.model());
        i.setCapacityEggs(request.capacityEggs());
        i.setStatus(request.status() != null && !request.status().isBlank()
                ? parse(Incubator.Status.class, request.status(), "status") : Incubator.Status.AVAILABLE);
        i.setCreatedAt(Instant.now());
        i.setUpdatedAt(Instant.now());
        return incubatorRepository.save(i);
    }

    @Transactional(readOnly = true)
    public List<Incubator> listIncubators(UUID hatcheryId) {
        return incubatorRepository.findByHatcheryId(hatcheryId);
    }

    public EggBatch createEggBatch(EggBatchRequest request) {
        EggBatch eb = new EggBatch();
        eb.setId(UUID.randomUUID());
        eb.setBatchCode(request.batchCode());
        eb.setHatcheryId(request.hatcheryId());
        eb.setOriginFlockId(request.originFlockId());
        eb.setOriginSiteId(request.originSiteId());
        eb.setBreedCode(request.breedCode());
        eb.setCollectionDate(request.collectionDate());
        eb.setQtyAccepted(request.qtyAccepted());
        eb.setQtyAvailable(request.qtyAccepted());
        eb.setQtySet(0);
        eb.setStatus(EggBatch.Status.IN_STORE);
        eb.setCreatedAt(Instant.now());
        eb.setUpdatedAt(Instant.now());
        return eggBatchRepository.save(eb);
    }

    @Transactional(readOnly = true)
    public List<EggBatch> listEggBatches(UUID hatcheryId) {
        return eggBatchRepository.findByHatcheryId(hatcheryId);
    }

    public IncubationBatch createIncubationBatch(IncubationBatchRequest request) {
        requireHatchery(request.hatcheryId());
        if (request.qtySet() == null || request.qtySet() <= 0) {
            throw new ValidationException("Number of eggs set must be greater than zero");
        }
        if (request.setterId() != null) {
            Incubator setter = incubatorRepository.findById(request.setterId())
                    .filter(x -> x.getHatcheryId().equals(request.hatcheryId()))
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Setter does not belong to this hatchery"));
            if (setter.getType() == Incubator.Type.HATCHER) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Eggs are set into a setter (or combi), not a hatcher");
            }
        }
        IncubationBatch ib = new IncubationBatch();
        ib.setId(UUID.randomUUID());
        ib.setBatchCode(request.batchCode().trim());
        ib.setHatcheryId(request.hatcheryId());
        ib.setSetterId(request.setterId());
        ib.setSetAt(request.setAt() != null ? request.setAt() : Instant.now());
        ib.setExpectedHatchDate(request.expectedHatchDate());
        ib.setQtySet(request.qtySet());
        ib.setStatus(IncubationBatch.Status.SET);
        ib.setCreatedAt(Instant.now());
        ib.setUpdatedAt(Instant.now());
        return incubationBatchRepository.save(ib);
    }

    @Transactional(readOnly = true)
    public List<IncubationBatch> listIncubationBatches(UUID hatcheryId) {
        return incubationBatchRepository.findByHatcheryId(hatcheryId);
    }

    public ChickBatch createChickBatch(ChickBatchRequest request) {
        requireHatchery(request.hatcheryId());
        if (request.qtyAvailable() == null || request.qtyAvailable() <= 0) {
            throw new ValidationException("Number of chicks must be greater than zero");
        }
        ChickBatch cb = new ChickBatch();
        cb.setId(UUID.randomUUID());
        cb.setBatchCode(request.batchCode().trim());
        cb.setHatcheryId(request.hatcheryId());
        cb.setHatchRecordId(request.hatchRecordId());
        cb.setHatchDate(request.hatchDate() != null ? request.hatchDate() : Instant.now());
        cb.setGrade(request.grade());
        cb.setQtyAvailable(request.qtyAvailable());
        cb.setQtyBoxed(0);
        cb.setStatus(ChickBatch.Status.AVAILABLE);
        cb.setCreatedAt(Instant.now());
        cb.setUpdatedAt(Instant.now());
        return chickBatchRepository.save(cb);
    }

    @Transactional(readOnly = true)
    public List<ChickBatch> listChickBatches(UUID hatcheryId) {
        return chickBatchRepository.findByHatcheryId(hatcheryId);
    }

    private Hatchery requireHatchery(UUID id) {
        return hatcheryRepository.findById(id).orElseThrow(() -> new EntityNotFoundException("Hatchery not found"));
    }

    private static void apply(Hatchery h, HatcheryRequest request) {
        h.setCode(request.code().trim());
        h.setName(blankToNull(request.name()));
        h.setAddress(blankToNull(request.address()));
        h.setCounty(blankToNull(request.county()));
        h.setWeeklySetCapacity(request.weeklySetCapacity());
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static <E extends Enum<E>> E parse(Class<E> type, String value, String field) {
        try {
            return Enum.valueOf(type, value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new ValidationException("Invalid " + field + " '" + value + "'; use one of " + Arrays.toString(type.getEnumConstants()));
        }
    }

    private void publishDirectory(Hatchery saved) {
        outboxPublisher.publish(Topics.SITE_DIRECTORY, new DomainEvent<>(UUID.randomUUID(), "site.directory.upserted", 1, "SiteDirectory", saved.getId(), saved.getId(), null,
                new SiteDirectoryPayload(saved.getId(), "HATCHERY", saved.getCode(), saved.getName(), saved.getAddress(), saved.getCounty(), saved.isActive(), "hatchery-service", Instant.now())));
    }

    private HatcheryResponse toResponse(Hatchery h, Stats s) {
        HatcheryTotal incubators = s.incubators().get(h.getId());
        HatcheryTotal incubating = s.incubating().get(h.getId());
        return new HatcheryResponse(h.getId(), h.getCode(), h.getName(), h.getAddress(), h.getCounty(), h.isActive(),
                h.getWeeklySetCapacity(), h.getCreatedAt(), h.getUpdatedAt(),
                incubators != null ? (int) nz(incubators.getItems()) : 0,
                incubators != null ? nz(incubators.getTotal()) : 0,
                total(s.eggs().get(h.getId())),
                incubating != null ? (int) nz(incubating.getItems()) : 0,
                incubating != null ? nz(incubating.getTotal()) : 0,
                total(s.chicks().get(h.getId())));
    }

    private static long total(HatcheryTotal t) {
        return t != null ? nz(t.getTotal()) : 0;
    }

    private static long nz(Long v) {
        return v != null ? v : 0;
    }

    private record Stats(Map<UUID, HatcheryTotal> incubators, Map<UUID, HatcheryTotal> eggs,
                         Map<UUID, HatcheryTotal> incubating, Map<UUID, HatcheryTotal> chicks) {
        static Stats load(HatcheryCoreService s) {
            return new Stats(
                    byHatchery(s.incubatorRepository.capacityByHatchery()),
                    byHatchery(s.eggBatchRepository.availableByHatchery(EnumSet.of(EggBatch.Status.IN_STORE, EggBatch.Status.PARTIALLY_SET))),
                    byHatchery(s.incubationBatchRepository.inProgressByHatchery(EnumSet.of(IncubationBatch.Status.SET,
                            IncubationBatch.Status.CANDLED, IncubationBatch.Status.TRANSFERRED))),
                    byHatchery(s.chickBatchRepository.availableByHatchery(ChickBatch.Status.AVAILABLE)));
        }

        private static Map<UUID, HatcheryTotal> byHatchery(List<HatcheryTotal> rows) {
            return rows.stream().collect(Collectors.toMap(HatcheryTotal::getSiteId, Function.identity()));
        }
    }
}

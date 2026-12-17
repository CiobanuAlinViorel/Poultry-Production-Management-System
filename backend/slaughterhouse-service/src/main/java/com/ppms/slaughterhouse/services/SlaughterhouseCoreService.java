package com.ppms.slaughterhouse.services;

import com.ppms.slaughterhouse.domain.*;
import com.ppms.slaughterhouse.dtos.CoreDtos.*;
import com.ppms.slaughterhouse.repositories.*;
import com.ppms.shared.domain.ScopeType;
import com.ppms.shared.events.DomainEvent;
import com.ppms.shared.events.OutboxPublisher;
import com.ppms.shared.events.SiteDirectoryPayload;
import com.ppms.shared.events.Topics;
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
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional
public class SlaughterhouseCoreService {

    private final SlaughterhouseRepository slaughterhouseRepository;
    private final LineRepository lineRepository;
    private final SlaughterSessionRepository slaughterSessionRepository;
    private final CustomerRepository customerRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final DispatchOrderRepository dispatchOrderRepository;
    private final OutboxPublisher outboxPublisher;
    private final ScopeGuard scope;

    public SlaughterhouseResponse createSlaughterhouse(SlaughterhouseRequest request) {
        Slaughterhouse s = new Slaughterhouse();
        s.setId(UUID.randomUUID());
        apply(s, request);
        s.setActive(request.active() == null || request.active());
        s.setCreatedAt(Instant.now());
        s.setUpdatedAt(Instant.now());
        Slaughterhouse saved = slaughterhouseRepository.save(s);
        publishDirectory(saved);
        return toResponse(saved, Stats.load(this));
    }

    public SlaughterhouseResponse updateSlaughterhouse(UUID id, SlaughterhouseRequest request) {
        Slaughterhouse s = requireSite(id);
        apply(s, request);
        if (request.active() != null) {
            s.setActive(request.active());
        }
        Slaughterhouse saved = slaughterhouseRepository.save(s);
        publishDirectory(saved);
        return toResponse(saved, Stats.load(this));
    }

    @Transactional(readOnly = true)
    public SlaughterhouseResponse getSlaughterhouse(UUID id) {
        return toResponse(requireSite(id), Stats.load(this));
    }

    /** Slaughterhouses the caller may see (all for global roles, otherwise those of their SLAUGHTERHOUSE-scoped roles). */
    @Transactional(readOnly = true)
    public List<SlaughterhouseResponse> listSlaughterhouses() {
        SiteFilter visible = scope.sites(Permissions.SLAUGHTERHOUSE_SITE_READ, ScopeType.SLAUGHTERHOUSE);
        Stats stats = Stats.load(this);
        return slaughterhouseRepository.findAll(Sort.by("name")).stream()
                .filter(s -> visible.allows(s.getId()))
                .map(s -> toResponse(s, stats))
                .toList();
    }

    public Line createLine(UUID slaughterhouseId, LineRequest request) {
        requireSite(slaughterhouseId);
        String code = request.code().trim();
        if (lineRepository.existsBySlaughterhouseIdAndCodeIgnoreCase(slaughterhouseId, code)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Line code already exists in this slaughterhouse");
        }
        Line l = new Line();
        l.setId(UUID.randomUUID());
        l.setSlaughterhouseId(slaughterhouseId);
        l.setCode(code);
        l.setName(request.name());
        l.setSpeedBph(request.speedBph());
        l.setActive(true);
        l.setCreatedAt(Instant.now());
        l.setUpdatedAt(Instant.now());
        return lineRepository.save(l);
    }

    @Transactional(readOnly = true)
    public List<Line> listLines(UUID slaughterhouseId) {
        return lineRepository.findBySlaughterhouseId(slaughterhouseId);
    }

    public SlaughterSession createSession(SlaughterSessionRequest request) {
        Slaughterhouse site = slaughterhouseRepository.findById(request.slaughterhouseId())
                .orElseThrow(() -> new EntityNotFoundException("Slaughterhouse not found"));
        if (slaughterSessionRepository.existsBySessionCodeIgnoreCase(request.sessionCode())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Session code already exists");
        }
        if (request.lineId() != null) {
            Line line = lineRepository.findById(request.lineId())
                    .orElseThrow(() -> new EntityNotFoundException("Line not found"));
            if (!line.getSlaughterhouseId().equals(request.slaughterhouseId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Line does not belong to slaughterhouse");
            }
        }
        if (request.birdsPlanned() != null && site.getDailyCapacityBirds() != null && request.birdsPlanned() > site.getDailyCapacityBirds()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Birds planned exceeds daily capacity");
        }
        SlaughterSession ss = new SlaughterSession();
        ss.setId(UUID.randomUUID());
        ss.setSlaughterhouseId(request.slaughterhouseId());
        ss.setLineId(request.lineId());
        ss.setSessionCode(request.sessionCode());
        ss.setStartedAt(request.startedAt());
        ss.setEndedAt(request.expectedEndAt());
        ss.setBirdsPlanned(request.birdsPlanned());
        ss.setStatus(SlaughterSession.Status.PLANNED);
        ss.setCreatedAt(Instant.now());
        ss.setUpdatedAt(Instant.now());
        SlaughterSession saved = slaughterSessionRepository.save(ss);
        outboxPublisher.publish(Topics.SLAUGHTERHOUSE_RECEPTION, new DomainEvent<>(UUID.randomUUID(), "slaughterhouse.session.planned", 1, "SlaughterSession", saved.getId(), site.getId(), null,
                new SlaughterSessionPlannedPayload(saved.getId(), saved.getSessionCode(), saved.getSlaughterhouseId(), saved.getLineId(), saved.getBirdsPlanned(), saved.getStartedAt())));
        return saved;
    }

    public record SlaughterSessionPlannedPayload(UUID sessionId, String sessionCode, UUID slaughterhouseId, UUID lineId, Integer birdsPlanned, Instant startedAt) {
    }

    @Transactional(readOnly = true)
    public List<SlaughterSession> listSessions(UUID slaughterhouseId) {
        return slaughterSessionRepository.findBySlaughterhouseId(slaughterhouseId);
    }

    public Customer createCustomer(CustomerRequest request) {
        if (customerRepository.existsByCodeIgnoreCase(request.code().trim())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Customer code already exists");
        }
        Customer c = new Customer();
        c.setId(UUID.randomUUID());
        c.setCode(request.code().trim());
        c.setName(request.name());
        c.setVatNo(request.vatNo());
        c.setAddress(request.address());
        c.setActive(true);
        c.setCreatedAt(Instant.now());
        c.setUpdatedAt(Instant.now());
        return customerRepository.save(c);
    }

    @Transactional(readOnly = true)
    public List<Customer> listCustomers() {
        return customerRepository.findAll(Sort.by("code"));
    }

    public SalesOrder createSalesOrder(SalesOrderRequest request) {
        requireCustomer(request.customerId());
        SalesOrder so = new SalesOrder();
        so.setId(UUID.randomUUID());
        so.setOrderNo(request.orderNo());
        so.setCustomerId(request.customerId());
        so.setOrderDate(request.orderDate() != null ? request.orderDate() : Instant.now());
        so.setRequestedDate(request.requestedDate());
        so.setStatus(SalesOrder.Status.DRAFT);
        so.setCreatedAt(Instant.now());
        so.setUpdatedAt(Instant.now());
        return salesOrderRepository.save(so);
    }

    @Transactional(readOnly = true)
    public List<SalesOrder> listSalesOrders() {
        return salesOrderRepository.findAll(Sort.by(Sort.Direction.DESC, "orderDate"));
    }

    public DispatchOrder createDispatchOrder(DispatchOrderRequest request) {
        requireCustomer(request.customerId());
        if (request.salesOrderId() != null) {
            SalesOrder order = salesOrderRepository.findById(request.salesOrderId())
                    .orElseThrow(() -> new EntityNotFoundException("Sales order not found"));
            if (!order.getCustomerId().equals(request.customerId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Sales order belongs to another customer");
            }
        }
        DispatchOrder d = new DispatchOrder();
        d.setId(UUID.randomUUID());
        d.setOrderNo(request.orderNo());
        d.setSalesOrderId(request.salesOrderId());
        d.setCustomerId(request.customerId());
        d.setDispatchDate(request.dispatchDate());
        d.setQuantity(request.quantity());
        d.setStatus(DispatchOrder.Status.PLANNED);
        d.setCreatedAt(Instant.now());
        d.setUpdatedAt(Instant.now());
        return dispatchOrderRepository.save(d);
    }

    @Transactional(readOnly = true)
    public List<DispatchOrder> listDispatchOrders() {
        return dispatchOrderRepository.findAll(Sort.by(Sort.Direction.DESC, "dispatchDate"));
    }

    private Slaughterhouse requireSite(UUID id) {
        return slaughterhouseRepository.findById(id).orElseThrow(() -> new EntityNotFoundException("Slaughterhouse not found"));
    }

    private void requireCustomer(UUID id) {
        if (!customerRepository.existsById(id)) {
            throw new EntityNotFoundException("Customer not found");
        }
    }

    private static void apply(Slaughterhouse s, SlaughterhouseRequest request) {
        s.setCode(request.code().trim());
        s.setName(blankToNull(request.name()));
        s.setAddress(blankToNull(request.address()));
        s.setCounty(blankToNull(request.county()));
        s.setDailyCapacityBirds(request.dailyCapacityBirds());
    }

    private static String blankToNull(String v) {
        return v == null || v.isBlank() ? null : v.trim();
    }

    private void publishDirectory(Slaughterhouse saved) {
        outboxPublisher.publish(Topics.SITE_DIRECTORY, new DomainEvent<>(UUID.randomUUID(), "site.directory.upserted", 1, "SiteDirectory", saved.getId(), saved.getId(), null,
                new SiteDirectoryPayload(saved.getId(), "SLAUGHTERHOUSE", saved.getCode(), saved.getName(), saved.getAddress(), saved.getCounty(), saved.isActive(), "slaughterhouse-service", Instant.now())));
    }

    private SlaughterhouseResponse toResponse(Slaughterhouse s, Stats stats) {
        SlaughterhouseTotal lines = stats.lines().get(s.getId());
        SlaughterhouseTotal sessions = stats.sessions().get(s.getId());
        return new SlaughterhouseResponse(s.getId(), s.getCode(), s.getName(), s.getAddress(), s.getCounty(), s.isActive(),
                s.getDailyCapacityBirds(), s.getCreatedAt(), s.getUpdatedAt(),
                lines != null ? (int) nz(lines.getItems()) : 0, lines != null ? nz(lines.getTotal()) : 0,
                sessions != null ? (int) nz(sessions.getItems()) : 0, sessions != null ? nz(sessions.getTotal()) : 0);
    }

    private static long nz(Long v) {
        return v != null ? v : 0;
    }

    private record Stats(Map<UUID, SlaughterhouseTotal> lines, Map<UUID, SlaughterhouseTotal> sessions) {
        static Stats load(SlaughterhouseCoreService s) {
            return new Stats(bySite(s.lineRepository.activeLinesBySite()),
                    bySite(s.slaughterSessionRepository.sessionsBySite(EnumSet.of(SlaughterSession.Status.PLANNED, SlaughterSession.Status.IN_PROGRESS))));
        }

        private static Map<UUID, SlaughterhouseTotal> bySite(List<SlaughterhouseTotal> rows) {
            return rows.stream().collect(Collectors.toMap(SlaughterhouseTotal::getSiteId, Function.identity()));
        }
    }
}

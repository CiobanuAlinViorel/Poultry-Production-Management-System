package com.ppms.slaughterhouse.controllers;

import org.springframework.security.access.prepost.PreAuthorize;
import com.ppms.slaughterhouse.domain.*;
import com.ppms.slaughterhouse.dtos.CoreDtos.*;
import com.ppms.slaughterhouse.services.SlaughterhouseCoreService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@PreAuthorize("@scope.hasModule('slaughterhouse')")
@RestController
@RequestMapping("/api/v1/slaughterhouse")
@RequiredArgsConstructor
public class SlaughterhouseController {

    private final SlaughterhouseCoreService service;

    @PreAuthorize("@scope.canGlobally('slaughterhouse:site:write')")
    @PostMapping("/sites")
    public ResponseEntity<SlaughterhouseResponse> createSite(@RequestBody @Valid SlaughterhouseRequest request) {
        return ResponseEntity.ok(service.createSlaughterhouse(request));
    }

    @PreAuthorize("@scope.can('slaughterhouse:site:read')")
    @GetMapping("/sites")
    public ResponseEntity<List<SlaughterhouseResponse>> listSites() {
        return ResponseEntity.ok(service.listSlaughterhouses());
    }

    @PreAuthorize("@scope.canAt('slaughterhouse:site:read', 'SLAUGHTERHOUSE', #id)")
    @GetMapping("/sites/{id}")
    public ResponseEntity<SlaughterhouseResponse> getSite(@PathVariable UUID id) {
        return ResponseEntity.ok(service.getSlaughterhouse(id));
    }

    @PreAuthorize("@scope.canAt('slaughterhouse:site:write', 'SLAUGHTERHOUSE', #id)")
    @PutMapping("/sites/{id}")
    public ResponseEntity<SlaughterhouseResponse> updateSite(@PathVariable UUID id, @RequestBody @Valid SlaughterhouseRequest request) {
        return ResponseEntity.ok(service.updateSlaughterhouse(id, request));
    }

    @PreAuthorize("@scope.canAt('slaughterhouse:line:write', 'SLAUGHTERHOUSE', #id)")
    @PostMapping("/sites/{id}/lines")
    public ResponseEntity<Line> createLine(@PathVariable UUID id, @RequestBody @Valid LineRequest request) {
        return ResponseEntity.ok(service.createLine(id, request));
    }

    @PreAuthorize("@scope.canAt('slaughterhouse:line:read', 'SLAUGHTERHOUSE', #id)")
    @GetMapping("/sites/{id}/lines")
    public ResponseEntity<List<Line>> listLines(@PathVariable UUID id) {
        return ResponseEntity.ok(service.listLines(id));
    }

    @PreAuthorize("@scope.canAt('slaughterhouse:session:write', 'SLAUGHTERHOUSE', #request.slaughterhouseId())")
    @PostMapping("/sessions")
    public ResponseEntity<SlaughterSession> createSession(@RequestBody @Valid SlaughterSessionRequest request) {
        return ResponseEntity.ok(service.createSession(request));
    }

    @PreAuthorize("@scope.canAt('slaughterhouse:session:read', 'SLAUGHTERHOUSE', #id)")
    @GetMapping("/sites/{id}/sessions")
    public ResponseEntity<List<SlaughterSession>> listSessions(@PathVariable UUID id) {
        return ResponseEntity.ok(service.listSessions(id));
    }

    @PreAuthorize("@scope.can('slaughterhouse:customer:write')")
    @PostMapping("/customers")
    public ResponseEntity<Customer> createCustomer(@RequestBody @Valid CustomerRequest request) {
        return ResponseEntity.ok(service.createCustomer(request));
    }

    @PreAuthorize("@scope.can('slaughterhouse:customer:read')")
    @GetMapping("/customers")
    public ResponseEntity<List<Customer>> listCustomers() {
        return ResponseEntity.ok(service.listCustomers());
    }

    @PreAuthorize("@scope.can('slaughterhouse:sales-order:write')")
    @PostMapping("/sales-orders")
    public ResponseEntity<SalesOrder> createSalesOrder(@RequestBody @Valid SalesOrderRequest request) {
        return ResponseEntity.ok(service.createSalesOrder(request));
    }

    @PreAuthorize("@scope.can('slaughterhouse:sales-order:read')")
    @GetMapping("/sales-orders")
    public ResponseEntity<List<SalesOrder>> listSalesOrders() {
        return ResponseEntity.ok(service.listSalesOrders());
    }

    @PreAuthorize("@scope.can('slaughterhouse:dispatch-order:write')")
    @PostMapping("/dispatch-orders")
    public ResponseEntity<DispatchOrder> createDispatchOrder(@RequestBody @Valid DispatchOrderRequest request) {
        return ResponseEntity.ok(service.createDispatchOrder(request));
    }

    @PreAuthorize("@scope.can('slaughterhouse:dispatch-order:read')")
    @GetMapping("/dispatch-orders")
    public ResponseEntity<List<DispatchOrder>> listDispatchOrders() {
        return ResponseEntity.ok(service.listDispatchOrders());
    }
}

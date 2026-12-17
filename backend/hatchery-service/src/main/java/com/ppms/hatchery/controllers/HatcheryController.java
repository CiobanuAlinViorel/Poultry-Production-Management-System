package com.ppms.hatchery.controllers;

import org.springframework.security.access.prepost.PreAuthorize;
import com.ppms.hatchery.domain.*;
import com.ppms.hatchery.dtos.*;
import com.ppms.hatchery.services.EggReceptionService;
import com.ppms.hatchery.services.HatcheryCoreService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@PreAuthorize("@scope.hasModule('hatchery')")
@RestController
@RequestMapping("/api/v1/hatchery")
@RequiredArgsConstructor
public class HatcheryController {

    private final HatcheryCoreService hatcheryCoreService;
    private final EggReceptionService eggReceptionService;

    @PreAuthorize("@scope.canGlobally('hatchery:site:write')")
    @PostMapping("/sites")
    public ResponseEntity<HatcheryResponse> createHatchery(@RequestBody @Valid HatcheryRequest request) {
        return ResponseEntity.ok(hatcheryCoreService.createHatchery(request));
    }

    @PreAuthorize("@scope.can('hatchery:site:read')")
    @GetMapping("/sites")
    public ResponseEntity<List<HatcheryResponse>> listHatcheries() {
        return ResponseEntity.ok(hatcheryCoreService.listHatcheries());
    }

    @PreAuthorize("@scope.canAt('hatchery:site:read', 'HATCHERY', #hatcheryId)")
    @GetMapping("/sites/{hatcheryId}")
    public ResponseEntity<HatcheryResponse> getHatchery(@PathVariable UUID hatcheryId) {
        return ResponseEntity.ok(hatcheryCoreService.getHatchery(hatcheryId));
    }

    @PreAuthorize("@scope.canAt('hatchery:site:write', 'HATCHERY', #hatcheryId)")
    @PutMapping("/sites/{hatcheryId}")
    public ResponseEntity<HatcheryResponse> updateHatchery(@PathVariable UUID hatcheryId, @RequestBody @Valid HatcheryRequest request) {
        return ResponseEntity.ok(hatcheryCoreService.updateHatchery(hatcheryId, request));
    }

    @PreAuthorize("@scope.canAt('hatchery:incubator:write', 'HATCHERY', #hatcheryId)")
    @PostMapping("/sites/{hatcheryId}/incubators")
    public ResponseEntity<Incubator> createIncubator(@PathVariable UUID hatcheryId, @RequestBody @Valid IncubatorRequest request) {
        return ResponseEntity.ok(hatcheryCoreService.createIncubator(hatcheryId, request));
    }

    @PreAuthorize("@scope.canAt('hatchery:incubator:read', 'HATCHERY', #hatcheryId)")
    @GetMapping("/sites/{hatcheryId}/incubators")
    public ResponseEntity<List<Incubator>> listIncubators(@PathVariable UUID hatcheryId) {
        return ResponseEntity.ok(hatcheryCoreService.listIncubators(hatcheryId));
    }

    @PreAuthorize("@scope.canAt('hatchery:egg-batch:write', 'HATCHERY', #request.hatcheryId())")
    @PostMapping("/egg-batches")
    public ResponseEntity<EggBatch> createEggBatch(@RequestBody @Valid EggBatchRequest request) {
        return ResponseEntity.ok(eggReceptionService.receive(request));
    }

    @PreAuthorize("@scope.canAt('hatchery:egg-batch:read', 'HATCHERY', #hatcheryId)")
    @GetMapping("/sites/{hatcheryId}/egg-batches")
    public ResponseEntity<List<EggBatch>> listEggBatches(@PathVariable UUID hatcheryId) {
        return ResponseEntity.ok(hatcheryCoreService.listEggBatches(hatcheryId));
    }

    @PreAuthorize("@scope.canAt('hatchery:incubation-batch:write', 'HATCHERY', #request.hatcheryId())")
    @PostMapping("/incubation-batches")
    public ResponseEntity<IncubationBatch> createIncubationBatch(@RequestBody @Valid IncubationBatchRequest request) {
        return ResponseEntity.ok(hatcheryCoreService.createIncubationBatch(request));
    }

    @PreAuthorize("@scope.canAt('hatchery:incubation-batch:read', 'HATCHERY', #hatcheryId)")
    @GetMapping("/sites/{hatcheryId}/incubation-batches")
    public ResponseEntity<List<IncubationBatch>> listIncubationBatches(@PathVariable UUID hatcheryId) {
        return ResponseEntity.ok(hatcheryCoreService.listIncubationBatches(hatcheryId));
    }

    @PreAuthorize("@scope.canAt('hatchery:chick-batch:write', 'HATCHERY', #request.hatcheryId())")
    @PostMapping("/chick-batches")
    public ResponseEntity<ChickBatch> createChickBatch(@RequestBody @Valid ChickBatchRequest request) {
        return ResponseEntity.ok(hatcheryCoreService.createChickBatch(request));
    }

    @PreAuthorize("@scope.canAt('hatchery:chick-batch:read', 'HATCHERY', #hatcheryId)")
    @GetMapping("/sites/{hatcheryId}/chick-batches")
    public ResponseEntity<List<ChickBatch>> listChickBatches(@PathVariable UUID hatcheryId) {
        return ResponseEntity.ok(hatcheryCoreService.listChickBatches(hatcheryId));
    }
}

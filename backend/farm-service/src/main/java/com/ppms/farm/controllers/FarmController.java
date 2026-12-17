package com.ppms.farm.controllers;

import org.springframework.security.access.prepost.PreAuthorize;
import com.ppms.farm.dtos.CoreDtos.*;
import com.ppms.farm.services.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@PreAuthorize("@scope.hasModule('farm')")
@RestController
@RequestMapping("/api/v1/farm")
@RequiredArgsConstructor
public class FarmController {
 private final FarmService farms; private final HouseService houses; private final SiloService silos; private final LotService lots;
 private final DailySheetService sheets; private final FarmDeliveryService deliveries;

 @PreAuthorize("@scope.can('farm:site:read')")
 @GetMapping("/farms") public List<FarmResponse> farms(){return farms.list();}
 @PreAuthorize("@scope.canAt('farm:site:read', 'FARM', #farmId)")
 @GetMapping("/farms/{farmId}") public FarmResponse farm(@PathVariable UUID farmId){return farms.get(farmId);}
 @PreAuthorize("@scope.canGlobally('farm:site:write')")
 @PostMapping("/farms") @ResponseStatus(HttpStatus.CREATED) public FarmResponse createFarm(@Valid @RequestBody FarmRequest request){return farms.create(request);}
 @PreAuthorize("@scope.canAt('farm:site:write', 'FARM', #farmId)")
 @PutMapping("/farms/{farmId}") public FarmResponse updateFarm(@PathVariable UUID farmId,@Valid @RequestBody FarmRequest request){return farms.update(farmId,request);}

 @PreAuthorize("@scope.canAt('farm:house:read', 'FARM', #farmId)")
 @GetMapping("/farms/{farmId}/houses") public List<HouseResponse> houses(@PathVariable UUID farmId){return houses.list(farmId);}
 @PreAuthorize("@scope.canAt('farm:house:write', 'FARM', #farmId)")
 @PostMapping("/farms/{farmId}/houses") @ResponseStatus(HttpStatus.CREATED) public HouseResponse createHouse(@PathVariable UUID farmId,@Valid @RequestBody HouseRequest request){return houses.create(farmId,request);}

 @PreAuthorize("@scope.canAt('farm:silo:read', 'FARM', #farmId)")
 @GetMapping("/farms/{farmId}/silos") public List<SiloResponse> silos(@PathVariable UUID farmId){return silos.list(farmId);}
 @PreAuthorize("@scope.canAt('farm:silo:write', 'FARM', #farmId)")
 @PostMapping("/farms/{farmId}/silos") @ResponseStatus(HttpStatus.CREATED) public SiloResponse createSilo(@PathVariable UUID farmId,@Valid @RequestBody SiloRequest request){return silos.create(farmId,request);}

 @PreAuthorize("@scope.canAt('farm:lot:read', 'FARM', #farmId)")
 @GetMapping("/farms/{farmId}/lots") public List<LotResponse> lots(@PathVariable UUID farmId){return lots.list(farmId);}
 @PreAuthorize("@scope.canAt('farm:lot:write', 'FARM', #farmId)")
 @PostMapping("/farms/{farmId}/lots") @ResponseStatus(HttpStatus.CREATED) public LotResponse createLot(@PathVariable UUID farmId,@Valid @RequestBody LotRequest request){return lots.create(farmId,request);}
 @PreAuthorize("@scope.canAt('farm:lot:close', 'FARM', @farmScope.ofLot(#lotId))")
 @PostMapping("/lots/{lotId}/close") public LotResponse closeLot(@PathVariable UUID lotId){return lots.close(lotId);}

 @PreAuthorize("@scope.canAt('farm:daily-sheet:read', 'FARM', @farmScope.ofLot(#lotId))")
 @GetMapping("/lots/{lotId}/daily-sheets") public List<DailySheetResponse> sheets(@PathVariable UUID lotId){return sheets.list(lotId);}
 @PreAuthorize("@scope.canAt('farm:daily-sheet:write', 'FARM', @farmScope.ofLot(#lotId))")
 @PostMapping("/lots/{lotId}/daily-sheets") @ResponseStatus(HttpStatus.CREATED) public DailySheetResponse recordSheet(@PathVariable UUID lotId,@Valid @RequestBody DailySheetRequest request){return sheets.record(lotId,request);}

 @PreAuthorize("@scope.canAt('farm:delivery:read', 'FARM', @farmScope.ofLot(#lotId))")
 @GetMapping("/lots/{lotId}/deliveries") public List<FarmDeliveryResponse> deliveries(@PathVariable UUID lotId){return deliveries.list(lotId);}
 @PreAuthorize("@scope.canAt('farm:delivery:write', 'FARM', @farmScope.ofLot(#lotId))")
 @PostMapping("/lots/{lotId}/deliveries") @ResponseStatus(HttpStatus.CREATED) public FarmDeliveryResponse recordDelivery(@PathVariable UUID lotId,@Valid @RequestBody FarmDeliveryRequest request){return deliveries.record(lotId,request);}
}

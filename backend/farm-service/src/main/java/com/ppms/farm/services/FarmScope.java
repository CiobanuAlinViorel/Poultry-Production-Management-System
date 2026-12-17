package com.ppms.farm.services;

import com.ppms.farm.domain.Lot;
import com.ppms.farm.repositories.LotRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

/** Resolves the farm that owns a lot, so {@code @PreAuthorize} can check site permissions on lot-level endpoints. */
@Component("farmScope")
@RequiredArgsConstructor
public class FarmScope {
    private final LotRepository lots;

    @Transactional(readOnly = true)
    public UUID ofLot(UUID lotId) {
        return lots.findById(lotId).map(Lot::getFarmId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Lot not found"));
    }
}

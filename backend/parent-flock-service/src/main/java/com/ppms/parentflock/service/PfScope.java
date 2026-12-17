package com.ppms.parentflock.service;

import com.ppms.parentflock.domain.Flock;
import com.ppms.parentflock.repository.FlockRepository;
import com.ppms.shared.exception.EntityNotFoundException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/** Resolves the breeder site of a flock, so {@code @PreAuthorize} can check site permissions on flock-level endpoints. */
@Component("pfScope")
public class PfScope {

    private final FlockRepository flockRepository;

    public PfScope(FlockRepository flockRepository) {
        this.flockRepository = flockRepository;
    }

    @Transactional(readOnly = true)
    public UUID ofFlock(UUID flockId) {
        return flockRepository.findById(flockId).map(Flock::getSiteId)
                .orElseThrow(() -> new EntityNotFoundException("Flock", flockId));
    }
}

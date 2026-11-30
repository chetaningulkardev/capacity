package dev.chetaningulkar.capacity.model;

/** Qualitative scale used for both risk impact and probability. */
public enum RiskLevel {
    LOW,
    MEDIUM,
    HIGH;

    /** Numeric weight used to compute the risk score. */
    public int weight() {
        return switch (this) {
            case LOW -> 1;
            case MEDIUM -> 2;
            case HIGH -> 3;
        };
    }
}


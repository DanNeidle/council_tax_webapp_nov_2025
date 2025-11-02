// (c) Tax Policy Associates Ltd 2025

document.addEventListener("DOMContentLoaded", async () => {
    // --- Core Data and Constants ---
    const AVERAGE_BAND_D = 2280; 
    
    // --- Band H Constants ---
    const BASE_BAND_H_TAX = 2 * AVERAGE_BAND_D; 
    const BAND_H_START_VALUE = 1500000;
    const TOTAL_PROPERTIES_OVER_1_5M = 154000;
    const MAX_PRICE = 210000000;
    const SLIDER_MAX = 20000000;

    // Detect embedding on taxpolicy.org.uk and hide header when embedded there
    (() => {
        const isEmbedded = window.self !== window.top;
        let referrerHost = "";
        if (document.referrer) {
            try {
                referrerHost = new URL(document.referrer).hostname;
            } catch (error) {
                referrerHost = "";
            }
        }
        const isTaxpolicyReferrer =
            referrerHost === "taxpolicy.org.uk" ||
            referrerHost.endsWith(".taxpolicy.org.uk");
        if (isEmbedded && isTaxpolicyReferrer) {
            document.body.classList.add("hide-header-on-embed");
        }
    })();

    const bandHBreakdown = {
        standard: 125000,
        single: 16000,
        disregarded: 2000,
        empty: 2000,
        second: 5000,
    };
    const totalPropertiesInBreakdown = Object.values(bandHBreakdown).reduce(
        (a, b) => a + b,
        0,
    );
    const weightedCharge =
        bandHBreakdown.standard * 1.0 +
        bandHBreakdown.single * 0.75 +
        bandHBreakdown.disregarded * 0.5 +
        bandHBreakdown.empty * 2.0 +
        bandHBreakdown.second * 2.0;
    const EFFECTIVE_RATE = weightedCharge / totalPropertiesInBreakdown;

    // --- Band G Constants ---
    const BASE_BAND_G_TAX = (15 / 9) * AVERAGE_BAND_D;
    const TOTAL_BAND_G_PROPERTIES = 888000;
    
    const bandGWeightedCharge =
        740000 * 1.0 + 130000 * 0.75 + 7000 * 0.5 + 7000 * 0.75 + 1000 * 0.5 + 3000 * 2.0;
    const EFFECTIVE_RATE_G = bandGWeightedCharge / TOTAL_BAND_G_PROPERTIES; 

    // --- State Management ---
    const initialState = {
        mode: "multiplier",
        percentType: "instead",
        isHSplit: false, 
        isSecondHome: false,
        selectedBandD: AVERAGE_BAND_D, // For personal calcs
        localAuthorityData: null, 
        bandBoundaries: [3000000, 5000000, 10000000],
        bandGMultiplier: 1.0, 
        bandHTotalMultiplier: 1.0, 
        savedRateValues: {
            multiplier: [1.0, 1.0, 1.0, 1.0], 
            percentage: [0, 0.5, 0.5, 0.5],
        },
    };
    let state = JSON.parse(JSON.stringify(initialState));

    // --- Formatting Helpers ---
    const formatToMillions = (num) =>
        `£${(Math.round(num / 1000000) + 0).toLocaleString()}m`;
    const formatToCurrency = (num) => `£${Math.round(num).toLocaleString()}`;
    const formatSliderTooltip = (value) =>
        `£${(value / 1000000).toFixed(2)}m`.replace(".00", "");

    // --- Estimation Helpers ---
    const estimationCache = new Map();

    function linearInterpolate(x, xp, fp) {
        if (x <= xp[0]) return fp[0];
        if (x >= xp[xp.length - 1]) return fp[xp.length - 1];
        for (let i = 0; i < xp.length - 1; i++) {
            if (x >= xp[i] && x <= xp[i + 1]) {
                return (
                    fp[i] +
                    ((x - xp[i]) * (fp[i + 1] - fp[i])) / (xp[i + 1] - xp[i])
                );
            }
        }
        return fp[fp.length - 1];
    }
    function estimatePropertiesFromAted(lower, upper) {
        const MIN_LOWER_BOUND = 1500000;
        const VALUE_CAP = 210000000; 
        const INTERP_VALUES = [
            1000000, 2000000, 5000000, 10000000, 20000000,
        ];
        const INTERP_CUMULATIVE_COUNTS = [3230, 1740, 680, 270, 120];
        const PARETO_Xm = 20000000;
        const PARETO_N = 120;
        const PARETO_ALPHA = 1.176;
        if (upper < MIN_LOWER_BOUND) {
            return 0;
        }
        lower = Math.max(lower, MIN_LOWER_BOUND);
        if (upper < lower) {
            return 0;
        }
        const getCumulativeCount = (value) => {
            const cappedValue = Math.min(value, VALUE_CAP);
            if (cappedValue <= PARETO_Xm) {
                return linearInterpolate(
                    cappedValue,
                    INTERP_VALUES,
                    INTERP_CUMULATIVE_COUNTS,
                );
            } else {
                return PARETO_N * (PARETO_Xm / cappedValue) ** PARETO_ALPHA;
            }
        };
        const countAboveLower = getCumulativeCount(lower);
        const countAboveUpper = getCumulativeCount(upper);
        return countAboveLower - countAboveUpper;
    }
    const TOTAL_ATED_PROPERTIES_OVER_1_5M = estimatePropertiesFromAted(1500000, MAX_PRICE);
    const ADJUSTED_STAMP_DUTY_PROPERTIES_OVER_1_5M = 
        TOTAL_PROPERTIES_OVER_1_5M - TOTAL_ATED_PROPERTIES_OVER_1_5M;
    function getPropertyDistribution() {
        const cacheKey = "distribution";
        if (estimationCache.has(cacheKey)) return estimationCache.get(cacheKey);
        const original_total_over_1_5m = 10600.0,
            original_cumulative_counts = [0, 5100, 8200, 9200, 9600, 10300],
            original_count_over_10m = 300.0;
        const scaling_factor =
            ADJUSTED_STAMP_DUTY_PROPERTIES_OVER_1_5M / original_total_over_1_5m;
        const scaled_cumulative_counts = original_cumulative_counts.map(
                (c) => c * scaling_factor,
            ),
            scaled_total_count_over_10m =
                original_count_over_10m * scaling_factor;
        const known_prices_m = [1.5, 2.0, 3.0, 4.0, 5.0, 10.0],
            alpha = 1.736966;
        const log_prices = known_prices_m.map((p) => Math.log(p)),
            log_counts = scaled_cumulative_counts.map((c) => Math.log1p(c));
        const get_cumulative_count_at_price = (price_gbp) => {
            price_gbp = Math.min(price_gbp, MAX_PRICE);
            const price_m = price_gbp / 1000000;
            if (price_m <= 10.0)
                return Math.expm1(
                    linearInterpolate(
                        Math.log(price_m),
                        log_prices,
                        log_counts,
                    ),
                );
            else {
                const max_price_m = MAX_PRICE / 1000000;
                const numerator = 10.0 ** -alpha - price_m ** -alpha,
                    denominator = 10.0 ** -alpha - max_price_m ** -alpha;
                return (
                    scaled_cumulative_counts[
                        scaled_cumulative_counts.length - 1
                    ] +
                    scaled_total_count_over_10m * (numerator / denominator)
                );
            }
        };
        estimationCache.set(cacheKey, get_cumulative_count_at_price);
        return get_cumulative_count_at_price;
    }
    function estimatePropertiesFromStampReturns(lower_bound, upper_bound) {
        const get_cumulative_count_at_price = getPropertyDistribution();
        const clamped_lower = Math.max(lower_bound, BAND_H_START_VALUE);
        const clamped_upper = isFinite(upper_bound) ? upper_bound : MAX_PRICE;
        const stampDutyEstimate =
            get_cumulative_count_at_price(clamped_upper) -
            get_cumulative_count_at_price(clamped_lower);
        const atedEstimate = estimatePropertiesFromAted(lower_bound, upper_bound);
        return stampDutyEstimate + atedEstimate;
    }
    function estimateAverageValueInBand(lower_bound, upper_bound) {
        const cacheKey = `avg-${lower_bound}-${upper_bound}`;
        if (estimationCache.has(cacheKey)) return estimationCache.get(cacheKey);
        lower_bound = Math.max(lower_bound, BAND_H_START_VALUE);
        upper_bound = isFinite(upper_bound) ? upper_bound : MAX_PRICE;
        const totalProperties = estimatePropertiesFromStampReturns(
            lower_bound,
            upper_bound,
        );
        if (totalProperties < 1) return (lower_bound + upper_bound) / 2;
        let totalValue = 0;
        const steps = 100,
            stepSize = (upper_bound - lower_bound) / steps;
        for (let i = 0; i < steps; i++) {
            const slice_low = lower_bound + i * stepSize,
                slice_high = slice_low + stepSize;
            totalValue +=
                estimatePropertiesFromStampReturns(slice_low, slice_high) *
                (slice_low + stepSize / 2);
        }
        const averageValue = totalValue / totalProperties;
        estimationCache.set(cacheKey, averageValue);
        return averageValue;
    }

    
    // --- DOM Element References ---
    const dom = {
        mainContainer: document.querySelector('.container'),
        revenueDifference: document.getElementById("revenue-difference"),
        rateHeader: document.getElementById("rate-header"),
        rateHeaderDesktopLabel: document.querySelector("#rate-header .label-desktop"),
        rateHeaderMobileLabel: document.querySelector("#rate-header .label-mobile"),
        percentageOptions: document.getElementById("percentage-options"),
        modeRadios: document.querySelectorAll('input[name="mode"]'),
        percentTypeRadios: document.querySelectorAll(
            'input[name="percent-type"]',
        ),
        bandSlider: document.getElementById("band-slider"),
        
        dropdown: document.getElementById('local-authority-dropdown'),
        splitHToggle: document.getElementById('split-h-bands-toggle'),
        secondHomeToggle: document.getElementById('second-home-toggle'),
        
        bandSliderContainer: document.getElementById('band-slider-container'),
        bandSliderLabel: document.getElementById('band-slider-label'),
        hBandTaxTypeControl: document.getElementById('h-band-tax-type-control'),

        // --- Policy Table Refs ---
        bandsG: {
            props: document.getElementById("g-props"),
            average: document.getElementById("g-average"),
            newRevenue: document.getElementById("g-new-revenue"),
            slider: document.querySelector('.rate-slider[data-band="g"]'),
            rateVal: document.getElementById("g-rate-val"),
            rateSuffix: document.getElementById("g-rate-suffix"),
        },
        bandsHTotal: {
            row: document.querySelector('.bands-table .h-total-row'),
            props: document.getElementById("h-total-props"),
            average: document.getElementById("h-total-average"),
            newRevenue: document.getElementById("h-total-new-revenue"),
            slider: document.querySelector('.rate-slider[data-band="h_total"]'),
            rateVal: document.getElementById("h-total-rate-val"),
            rateSuffix: document.getElementById("h-total-rate-suffix"),
        },
        bands: Array.from({ length: 4 }, (_, i) => {
            const slider = document.querySelector(
                `.bands-table .rate-slider[data-band="${i}"]`,
            );
            return {
                props: document.getElementById(`h${i + 1}-props`),
                average: document.getElementById(`h${i + 1}-average`),
                newRevenue: document.getElementById(`h${i + 1}-new-revenue`),
                slider: slider,
                rateVal: slider.parentElement.querySelector(".rate-val"),
            };
        }),
        bandDisplays: { // Policy table H-band ranges
            h1Top: document.getElementById("h1-top-display"),
            h2Low: document.getElementById("h2-low-display"),
            h2Top: document.getElementById("h2-top-display"),
            h3Low: document.getElementById("h3-low-display"),
            h3Top: document.getElementById("h3-top-display"),
            h4Low: document.getElementById("h4-low-display"),
        },

        // --- Impact Table Refs ---
        impactG: {
            current: document.getElementById("impact-g-current"),
            new: document.getElementById("impact-g-new"),
            increase: document.getElementById("impact-g-increase"),
        },
        impactHTotal: {
            current: document.getElementById("impact-h-total-current"),
            new: document.getElementById("impact-h-total-new"),
            increase: document.getElementById("impact-h-total-increase"),
        },
        impactBands: Array.from({ length: 4 }, (_, i) => ({
            current: document.getElementById(`impact-h${i + 1}-current`),
            new: document.getElementById(`impact-h${i + 1}-new`),
            increase: document.getElementById(`impact-h${i + 1}-increase`),
        })),
        impactBandDisplays: { // Impact table H-band ranges
            h1Top: document.getElementById("impact-h1-top-display"),
            h2Low: document.getElementById("impact-h2-low-display"),
            h2Top: document.getElementById("impact-h2-top-display"),
            h3Low: document.getElementById("impact-h3-low-display"),
            h3Top: document.getElementById("impact-h3-top-display"),
            h4Low: document.getElementById("impact-h4-low-display"),
        },
    };

    function setRateHeaderLabels(desktopText, mobileText) {
        if (dom.rateHeaderDesktopLabel && dom.rateHeaderMobileLabel) {
            dom.rateHeaderDesktopLabel.textContent = desktopText;
            dom.rateHeaderMobileLabel.textContent = mobileText;
        } else if (dom.rateHeader) {
            dom.rateHeader.textContent = desktopText;
        }
    }

    const yieldTooltip = (() => {
        const tooltip = document.createElement("div");
        tooltip.className = "yield-tooltip";
        document.body.appendChild(tooltip);
        const attachedCells = new WeakSet();
        let hideTimer = null;

        const hide = () => {
            tooltip.classList.remove("visible");
        };

        const scheduleHide = (delay = 1500) => {
            if (hideTimer) clearTimeout(hideTimer);
            hideTimer = setTimeout(() => {
                hide();
                hideTimer = null;
            }, delay);
        };

        const show = (cell, text) => {
            if (!text) return;
            if (hideTimer) {
                clearTimeout(hideTimer);
                hideTimer = null;
            }
            tooltip.textContent = text;
            const rect = cell.getBoundingClientRect();
            tooltip.style.left = `${window.scrollX + rect.left + rect.width / 2}px`;
            tooltip.style.top = `${window.scrollY + rect.top}px`;
            tooltip.classList.add("visible");
        };

        const getTooltipText = (cell) => {
            const props = cell.dataset.properties;
            if (!props) return "";
            return `${props} properties`;
        };

        const attach = (cell) => {
            if (!cell || attachedCells.has(cell)) return;
            attachedCells.add(cell);
            cell.setAttribute("tabindex", "0");

            const handleEnter = () => {
                const text = getTooltipText(cell);
                if (text) show(cell, text);
            };
            const handleLeave = () => {
                scheduleHide(200);
            };
            const handleTouchStart = () => {
                const text = getTooltipText(cell);
                if (!text) return;
                show(cell, text);
                scheduleHide(2000);
            };

            cell.addEventListener("mouseenter", handleEnter);
            cell.addEventListener("mouseleave", handleLeave);
            cell.addEventListener("focus", handleEnter);
            cell.addEventListener("blur", hide);
            cell.addEventListener("touchstart", handleTouchStart, { passive: true });
            cell.addEventListener("touchcancel", hide, { passive: true });
        };

        return { attach, hide };
    })();

    // --- Calculations & UI Updates ---

    function update() {
        // ===================================
        // 1. POLICY & REVENUE CALCULATION
        // ===================================
        
        let totalHRevenue = 0;
        let boundaries = [BAND_H_START_VALUE, ...state.bandBoundaries, Infinity];

        if (state.isHSplit) {
            const [b1, b2, b3] = state.bandBoundaries.map(formatSliderTooltip);
            // Policy Table
            dom.bandDisplays.h1Top.textContent = b1;
            dom.bandDisplays.h2Low.textContent = b1;
            dom.bandDisplays.h2Top.textContent = b2;
            dom.bandDisplays.h3Low.textContent = b2;
            dom.bandDisplays.h3Top.textContent = b3;
            dom.bandDisplays.h4Low.textContent = b3;
            // Impact Table
            dom.impactBandDisplays.h1Top.textContent = b1;
            dom.impactBandDisplays.h2Low.textContent = b1;
            dom.impactBandDisplays.h2Top.textContent = b2;
            dom.impactBandDisplays.h3Low.textContent = b2;
            dom.impactBandDisplays.h3Top.textContent = b3;
            dom.impactBandDisplays.h4Low.textContent = b3;
        }

        // --- H-Band Revenue Loop ---
        if (state.isHSplit) {
            for (let i = 0; i < dom.bands.length; i++) {
                const band = dom.bands[i];
                const rate = parseFloat(band.slider.value);
                band.rateVal.textContent = state.mode === 'multiplier' ? rate.toFixed(2) : rate.toFixed(1); 

                const propertyCount = estimatePropertiesFromStampReturns(boundaries[i], boundaries[i+1]);
                let bandRevenue = 0;

                if (propertyCount > 0) {
                    let totalAvgTax_Revenue = 0;
                    if (state.mode === "multiplier") {
                        totalAvgTax_Revenue = rate * BASE_BAND_H_TAX; 
                    } else {
                        const avgValue = estimateAverageValueInBand(boundaries[i], boundaries[i+1]);
                        const rates = dom.bands.map((b) => parseFloat(b.slider.value) / 100);
                        let marginalTax = 0;
                        for (let k = 0; k < i; k++) {
                            const lower = boundaries[k];
                            const upper = boundaries[k + 1];
                            const width = Math.max(0, Math.min(upper, avgValue) - lower);
                            marginalTax += rates[k] * width;
                        }
                        const currentExcess = Math.max(0, avgValue - boundaries[i]);
                        marginalTax += rates[i] * currentExcess;
                        totalAvgTax_Revenue = BASE_BAND_H_TAX + marginalTax;
                    }
                    const avgIncrease_Revenue = totalAvgTax_Revenue - BASE_BAND_H_TAX;
                    bandRevenue = propertyCount * avgIncrease_Revenue * EFFECTIVE_RATE;
                }
                totalHRevenue += bandRevenue;
                const roundedProps = Number.isFinite(propertyCount)
                    ? Math.max(0, Math.round(propertyCount))
                    : 0;
                band.props.textContent = roundedProps.toLocaleString();
                band.newRevenue.textContent = formatToMillions(bandRevenue);
                band.newRevenue.removeAttribute("title");
                band.newRevenue.dataset.properties = roundedProps.toLocaleString();
                yieldTooltip.attach(band.newRevenue);
                if (band.average) {
                    const averageIncrease = propertyCount > 0
                        ? bandRevenue / propertyCount
                        : 0;
                    band.average.textContent = formatToCurrency(averageIncrease);
                }
            }
        } else {
            // --- H-Total Revenue ---
            const rate = state.bandHTotalMultiplier;
            const propertyCount = TOTAL_PROPERTIES_OVER_1_5M;
            const totalAvgTax_Revenue = rate * BASE_BAND_H_TAX;
            const avgIncrease_Revenue = totalAvgTax_Revenue - BASE_BAND_H_TAX;
            totalHRevenue = propertyCount * avgIncrease_Revenue * EFFECTIVE_RATE;

            dom.bandsHTotal.props.textContent = propertyCount.toLocaleString();
            dom.bandsHTotal.newRevenue.textContent = formatToMillions(totalHRevenue);
            dom.bandsHTotal.newRevenue.removeAttribute("title");
            dom.bandsHTotal.newRevenue.dataset.properties = propertyCount.toLocaleString();
            yieldTooltip.attach(dom.bandsHTotal.newRevenue);
            if (dom.bandsHTotal.average) {
                const averageIncrease = propertyCount > 0
                    ? totalHRevenue / propertyCount
                    : 0;
                dom.bandsHTotal.average.textContent = formatToCurrency(averageIncrease);
            }
        }

        // --- Band G Revenue ---
        const newBandGMultiplier_Revenue = state.bandGMultiplier;
        const newBandGTax_Revenue = newBandGMultiplier_Revenue * BASE_BAND_G_TAX;
        const bandGIncrease_Revenue = newBandGTax_Revenue - BASE_BAND_G_TAX;
        const bandGRevenue = TOTAL_BAND_G_PROPERTIES * bandGIncrease_Revenue * EFFECTIVE_RATE_G;

        dom.bandsG.props.textContent = TOTAL_BAND_G_PROPERTIES.toLocaleString();
        dom.bandsG.newRevenue.textContent = formatToMillions(bandGRevenue);
        dom.bandsG.newRevenue.removeAttribute("title");
        dom.bandsG.newRevenue.dataset.properties = TOTAL_BAND_G_PROPERTIES.toLocaleString();
        yieldTooltip.attach(dom.bandsG.newRevenue);
        if (dom.bandsG.average) {
            const averageIncrease = TOTAL_BAND_G_PROPERTIES > 0
                ? bandGRevenue / TOTAL_BAND_G_PROPERTIES
                : 0;
            dom.bandsG.average.textContent = formatToCurrency(averageIncrease);
        }
        
        // --- Total Revenue Banner ---
        const totalRevenue = bandGRevenue + totalHRevenue;
        dom.revenueDifference.textContent = formatToMillions(totalRevenue);

        // ===================================
        // 2. PERSONAL IMPACT CALCULATION
        // ===================================
        
        const selectedBandDBase = state.selectedBandD;
        const selectedBandGBase = (15 / 9) * selectedBandDBase;
        const selectedBandHBase = 2 * selectedBandDBase;
        const premiumMultiplier = state.isSecondHome ? 2.0 : 1.0;

        // --- G-Band Impact ---
        const newBandGTax_Display = state.bandGMultiplier * selectedBandGBase;
        dom.impactG.current.textContent = formatToCurrency(selectedBandGBase * premiumMultiplier);
        dom.impactG.new.textContent = formatToCurrency(newBandGTax_Display * premiumMultiplier);
        dom.impactG.increase.textContent = formatToCurrency((newBandGTax_Display - selectedBandGBase) * premiumMultiplier);

        // --- H-Band Impact ---
        if (state.isHSplit) {
            for (let i = 0; i < dom.impactBands.length; i++) {
                const band = dom.impactBands[i];
                const rate = parseFloat(dom.bands[i].slider.value); // Read from policy slider
                
                band.current.textContent = formatToCurrency(selectedBandHBase * premiumMultiplier);
                
                let newTax_Display = 0;
                if (state.mode === "multiplier") {
                    newTax_Display = rate * selectedBandHBase;
                } else {
                    const avgValue = estimateAverageValueInBand(boundaries[i], boundaries[i+1]);
                    const rates = dom.bands.map((b) => parseFloat(b.slider.value) / 100);
                    let marginalTax = 0;
                    for (let k = 0; k < i; k++) {
                        const lower = boundaries[k];
                        const upper = boundaries[k + 1];
                        const width = Math.max(0, Math.min(upper, avgValue) - lower);
                        marginalTax += rates[k] * width;
                    }
                    const currentExcess = Math.max(0, avgValue - boundaries[i]);
                    marginalTax += rates[i] * currentExcess;
                    newTax_Display = selectedBandHBase + marginalTax;
                }
                
                band.new.textContent = formatToCurrency(newTax_Display * premiumMultiplier);
                band.increase.textContent = formatToCurrency((newTax_Display - selectedBandHBase) * premiumMultiplier);
            }
        } else {
            // --- H-Total Impact ---
            const newHTotalTax_Display = state.bandHTotalMultiplier * selectedBandHBase;
            dom.impactHTotal.current.textContent = formatToCurrency(selectedBandHBase * premiumMultiplier);
            dom.impactHTotal.new.textContent = formatToCurrency(newHTotalTax_Display * premiumMultiplier);
            dom.impactHTotal.increase.textContent = formatToCurrency((newHTotalTax_Display - selectedBandHBase) * premiumMultiplier);
        }
    }

    // Switch between multiplier and percentage modes (H-Bands only)
    function handleModeChange() {
        state.mode = document.querySelector('input[name="mode"]:checked').value;
        const isMultiplier = state.mode === "multiplier";

        dom.percentageOptions.classList.toggle("hidden", isMultiplier);
        const desktopLabel = isMultiplier
            ? "Multiplier (vs current)"
            : "Tax rate (%)";
        const mobileLabel = isMultiplier ? "Multiplier" : "Tax rate (%)";
        setRateHeaderLabels(desktopLabel, mobileLabel);

        const savedValues = state.savedRateValues[state.mode];

        dom.bands.forEach((band, index) => {
            const slider = band.slider;
            if (isMultiplier) {
                slider.min = 1.0; 
                slider.max = 10.0;
                slider.step = 0.25;
                slider.parentElement.querySelector(".rate-suffix").textContent = "x";
            } else {
                slider.min = 0.0;
                slider.max = 5.0;
                slider.step = 0.1;
                slider.parentElement.querySelector(".rate-suffix").textContent = "%";
            }
            slider.value = savedValues[index];
        });

        estimationCache.clear();
        update();
    }

    // Handle H-Band Split Toggle
    function handleHSplitToggle() {
        state.isHSplit = dom.splitHToggle.checked;
        dom.mainContainer.classList.toggle('h-bands-split', state.isHSplit);
        
        if (!state.isHSplit) {
            setRateHeaderLabels("Multiplier (vs current)", "Multiplier");
        } else {
            handleModeChange(); // Sets header text based on mode
        }
        update();
    }

    // --- Initial Setup ---
    noUiSlider.create(dom.bandSlider, {
        start: state.bandBoundaries,
        connect: [true, true, true, true],
        step: 250000,
        range: { min: BAND_H_START_VALUE, max: SLIDER_MAX },
        tooltips: { to: formatSliderTooltip, from: Number },
        pips: {
            mode: "values",
            values: [1500000, 5000000, 10000000, 15000000, 20000000],
            density: 4,
            format: { to: formatSliderTooltip, from: Number },
        },
    });

    const fixedMarker = document.createElement("div");
    fixedMarker.className = "fixed-start-marker";
    fixedMarker.innerHTML = "<span>£1.5m</span>";
    dom.bandSlider.appendChild(fixedMarker);

    // --- Event Listeners ---
    dom.splitHToggle.addEventListener('change', handleHSplitToggle);

    dom.bandSlider.noUiSlider.on("update", (values) => {
        state.bandBoundaries = values.map((v) => parseFloat(v));
        update();
    });

    dom.modeRadios.forEach((radio) =>
        radio.addEventListener("change", handleModeChange),
    );
    dom.percentTypeRadios.forEach((radio) => {
        radio.addEventListener("change", (e) => {
            state.percentType = e.target.value;
            update();
        });
    });

    // H-Band Split Sliders (H1-H4)
    dom.bands.forEach((band) => {
        band.slider.addEventListener("input", () => {
            const bandIndex = parseInt(band.slider.dataset.band, 10);
            const value = parseFloat(band.slider.value);
            state.savedRateValues[state.mode][bandIndex] = value;
            update();
        });
    });

    // G-Band Slider
    dom.bandsG.slider.min = 1.0; 
    dom.bandsG.slider.max = 10.0;
    dom.bandsG.slider.step = 0.25;
    dom.bandsG.slider.value = state.bandGMultiplier; 
    dom.bandsG.rateVal.textContent = parseFloat(state.bandGMultiplier).toFixed(2);
    dom.bandsG.rateSuffix.textContent = "x";
    dom.bandsG.slider.addEventListener("input", () => {
        const value = parseFloat(dom.bandsG.slider.value);
        state.bandGMultiplier = value;
        dom.bandsG.rateVal.textContent = value.toFixed(2);
        update();
    });

    // H-Total Slider
    dom.bandsHTotal.slider.min = 1.0;
    dom.bandsHTotal.slider.max = 10.0;
    dom.bandsHTotal.slider.step = 0.25;
    dom.bandsHTotal.slider.value = state.bandHTotalMultiplier;
    dom.bandsHTotal.rateVal.textContent = parseFloat(state.bandHTotalMultiplier).toFixed(2);
    dom.bandsHTotal.rateSuffix.textContent = "x";
    dom.bandsHTotal.slider.addEventListener("input", () => {
        const value = parseFloat(dom.bandsHTotal.slider.value);
        state.bandHTotalMultiplier = value;
        dom.bandsHTotal.rateVal.textContent = value.toFixed(2);
        update();
    });

    // --- Load CSV Data and Finalize Setup ---
    try {
        const response = await fetch('2025-26_band_d.csv');
        if (!response.ok) {
            throw new Error('Network response was not ok');
        }
        const text = await response.text();
        
        const lines = text.split('\n').slice(1); // split by line, skip header
        let districts = [];
        lines.forEach(line => {
            const parts = line.trim().split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
            if (parts.length >= 2) {
                const district = parts[0].trim().replace(/"/g, '');
                const band_d_string = parts[1].trim().replace(/"/g, '').replace(/,/g, '');
                const band_d = parseFloat(band_d_string);
                
                if (district && !isNaN(band_d)) {
                    districts.push({ name: district, value: band_d });
                }
            }
        });

        districts.sort((a, b) => a.name.localeCompare(b.name));

        dom.dropdown.innerHTML = `<option value="${AVERAGE_BAND_D}">England average</option>`;
        
        districts.forEach(d => {
            dom.dropdown.innerHTML += `<option value="${d.value}">${d.name}</option>`;
        });
        
        const localAuthorityData = new Map(districts.map(d => [d.name, d.value]));
        localAuthorityData.set("England average", AVERAGE_BAND_D);
        state.localAuthorityData = localAuthorityData;

    } catch (error) {
        console.error("Failed to load local authority data:", error);
        dom.dropdown.innerHTML = `<option value="${AVERAGE_BAND_D}">England average (data failed to load)</option>`;
        dom.dropdown.disabled = true;
    }

    // Add dropdown listener
    dom.dropdown.addEventListener('change', (e) => {
        state.selectedBandD = parseFloat(e.target.value);
        update();
    });

    // Second home toggle listener
    dom.secondHomeToggle.addEventListener('change', (e) => {
        state.isSecondHome = e.target.checked;
        update();
    });

    // Initialize the UI with defaults
    handleHSplitToggle(); // Run this once on load
});

"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { Plus, RefreshCw, Trash2, Edit2, Settings, Archive, ChevronDown, CheckCircle2, Box, PackagePlus, FileText, Sparkles, X, AlertCircle } from "lucide-react";
import { useRouter } from "next/navigation";

// Helper: get matching double-acting actuator (torque >= required) and potential alternative (<10% deficit)
const getDoubleActingMatchWithAlternative = (requiredTorque, airPressureBar, daData) => {
  const pressureKey = String(airPressureBar);

  const sorted = [...daData].sort(
    (a, b) =>
      (a?.torque_nm?.[pressureKey] || 0) -
      (b?.torque_nm?.[pressureKey] || 0)
  );

  const matchIndex = sorted.findIndex(
    (item) => (item?.torque_nm?.[pressureKey] || 0) >= requiredTorque
  );

  const standardMatch = matchIndex !== -1 ? sorted[matchIndex] : (sorted[sorted.length - 1] || null);

  let alternativeMatch = null;
  let diffPercentage = 0;
  let diffTorque = 0;
  let lowerTorque = 0;

  if (matchIndex > 0 && requiredTorque > 0) {
    const lowerMatch = sorted[matchIndex - 1];
    lowerTorque = lowerMatch?.torque_nm?.[pressureKey] || 0;

    if (lowerTorque > 0 && requiredTorque > lowerTorque) {
      diffTorque = requiredTorque - lowerTorque;
      diffPercentage = (diffTorque / lowerTorque) * 100;

      // Within 10% difference
      if (diffPercentage <= 10) {
        alternativeMatch = lowerMatch;
      }
    }
  }

  return {
    standardMatch,
    alternativeMatch,
    diffPercentage: Number(diffPercentage.toFixed(2)),
    diffTorque: Number(diffTorque.toFixed(1)),
    lowerTorque,
    standardTorque: standardMatch?.torque_nm?.[pressureKey] || 0
  };
};

// Helper: extract SA torque pairs based on failPosition and single/four torque mode
// Piston 0 = air_pressure_bar.start, Piston 90 = air_pressure_bar.end
// Spring 90 = spring_output.start, Spring 0 = spring_output.end
const getSingleActingTorquePairs = (item, pressureKey, failPosition, isFourTorqueMode, torques, valveType = "Ball Valve") => {
  const pressureData = item?.air_pressure_bar?.[pressureKey];
  const springData = item?.spring_output;
  if (!pressureData || !springData) return null;

  const piston0 = Number(pressureData.start || 0);
  const piston90 = Number(pressureData.end || 0);
  const spring90 = Number(springData.start || 0);
  const spring0 = Number(springData.end || 0);

  const isFailOpen = failPosition === "Fail Open - Single Acting";

  if (isFourTorqueMode) {
    const { bto = 0, eto = 0, btc = 0, etc = 0 } = torques || {};
    if (isFailOpen) {
      // fail_open: BTO -> Spring 90, ETO -> Spring 0, BTC -> Piston 0, ETC -> Piston 90
      return [
        { label: "BTO (Spring 90)", required: bto, actual: spring90 },
        { label: "ETO (Spring 0)", required: eto, actual: spring0 },
        { label: "BTC (Piston 0)", required: btc, actual: piston0 },
        { label: "ETC (Piston 90)", required: etc, actual: piston90 },
      ];
    } else {
      // fail_close: BTO -> Piston 0, ETO -> Piston 90, BTC -> Spring 90, ETC -> Spring 0
      return [
        { label: "BTO (Piston 0)", required: bto, actual: piston0 },
        { label: "ETO (Piston 90)", required: eto, actual: piston90 },
        { label: "BTC (Spring 90)", required: btc, actual: spring90 },
        { label: "ETC (Spring 0)", required: etc, actual: spring0 },
      ];
    }
  } else {
    const singleReq = torques?.single || 0;
    const singleWOFOS = torques?.singleWithoutFOS || 0;
    const isButterfly = valveType === "Butterfly Valve";

    if (isButterfly) {
      if (isFailOpen) {
        // fail_open (Butterfly): check air_pressure_bar end (Piston 90) and spring_output start (Spring 90) >= With FOS
        return [
          { label: "Piston 90 (Air End)", required: singleReq, actual: piston90 },
          { label: "Spring 90 (Spring Start)", required: singleReq, actual: spring90 },
        ];
      } else {
        // fail_close (Butterfly): check air_pressure_bar start (Piston 0) and spring_output end (Spring 0) >= With FOS
        return [
          { label: "Piston 0 (Air Start)", required: singleReq, actual: piston0 },
          { label: "Spring 0 (Spring End)", required: singleReq, actual: spring0 },
        ];
      }
    } else {
      // Ball Valve / Plug Valve:
      // Fail Close -> Piston 0 & Spring 0 >= With FOS, Piston 90 & Spring 90 >= Without FOS
      // Fail Open  -> Piston 90 & Spring 90 >= With FOS, Piston 0 & Spring 0 >= Without FOS
      if (isFailOpen) {
        return [
          { label: "Piston 90 (Air End)", required: singleReq, actual: piston90 },
          { label: "Spring 90 (Spring Start)", required: singleReq, actual: spring90 },
          { label: "Piston 0 (Air Start)", required: singleWOFOS, actual: piston0 },
          { label: "Spring 0 (Spring End)", required: singleWOFOS, actual: spring0 },
        ];
      } else {
        return [
          { label: "Piston 0 (Air Start)", required: singleReq, actual: piston0 },
          { label: "Spring 0 (Spring End)", required: singleReq, actual: spring0 },
          { label: "Piston 90 (Air End)", required: singleWOFOS, actual: piston90 },
          { label: "Spring 90 (Spring Start)", required: singleWOFOS, actual: spring90 },
        ];
      }
    }
  }
};

// Helper: get matching single-acting actuator with 10% alternative support
const getSingleActingMatchWithAlternative = (
  torques,
  airPressureBar,
  saData,
  failPosition,
  isFourTorqueMode,
  valveType = "Ball Valve"
) => {
  const pressureKey = String(airPressureBar);

  const hasRequired = isFourTorqueMode
    ? (torques?.bto > 0 || torques?.eto > 0 || torques?.btc > 0 || torques?.etc > 0)
    : (torques?.single > 0);

  // 1. Filter matching models (all required torques satisfied)
  const valid = (saData || []).filter((item) => {
    const pairs = getSingleActingTorquePairs(item, pressureKey, failPosition, isFourTorqueMode, torques, valveType);
    if (!pairs) return false;
    return pairs.every((p) => p.actual > 0 && p.actual >= p.required);
  });

  let standardMatch = null;
  if (valid.length > 0) {
    // Search in ascending order: lowest price / smallest model first, then lowest spring_qty (5, 6, 7, ...)
    const finalPool = [...valid];
    finalPool.sort((a, b) => {
      const priceDiff = (a.price_inr || 0) - (b.price_inr || 0);
      if (priceDiff !== 0) return priceDiff;

      const aModelNum = parseInt((a.model || "").match(/\d+/)?.[0] || "0", 10);
      const bModelNum = parseInt((b.model || "").match(/\d+/)?.[0] || "0", 10);
      if (aModelNum !== bModelNum) return aModelNum - bModelNum;

      const springDiff = (a.spring_qty || 0) - (b.spring_qty || 0);
      if (springDiff !== 0) return springDiff;

      const aStart = a.air_pressure_bar?.[pressureKey]?.start || 0;
      const bStart = b.air_pressure_bar?.[pressureKey]?.start || 0;
      return aStart - bStart;
    });

    standardMatch = finalPool[0];
  }

  let alternativeMatch = null;
  let diffPercentage = 0;
  let diffTorque = 0;
  let lowerTorque = 0;
  let altPairs = null;

  if (hasRequired) {
    // Find candidates that don't satisfy all >= conditions, but every deficit is <= 10%
    // Must not be more expensive than standardMatch
    const candidates = (saData || [])
      .map((item) => {
        if (standardMatch && (item.price_inr || 0) > (standardMatch.price_inr || 0)) {
          return null;
        }
        if (
          standardMatch &&
          item.model === standardMatch.model &&
          item.spring_qty === standardMatch.spring_qty
        ) {
          return null;
        }

        const pairs = getSingleActingTorquePairs(item, pressureKey, failPosition, isFourTorqueMode, torques, valveType);
        if (!pairs) return null;

        // If it already satisfies all, it's not a lower alternative
        const satisfiesAll = pairs.every((p) => p.actual > 0 && p.actual >= p.required);
        if (satisfiesAll) return null;

        // Every pair with required > 0 must have actual > 0
        const activePairs = pairs.filter((p) => p.required > 0);
        if (activePairs.length === 0 || activePairs.some((p) => p.actual <= 0)) return null;

        let maxDeficitPct = 0;
        let maxDeficitNm = 0;
        for (const p of activePairs) {
          if (p.actual < p.required) {
            const dNm = p.required - p.actual;
            const dPct = (dNm / p.actual) * 100;
            if (dPct > maxDeficitPct) {
              maxDeficitPct = dPct;
              maxDeficitNm = dNm;
            }
          }
        }

        if (maxDeficitPct > 0 && maxDeficitPct <= 10) {
          const minActual = Math.min(...activePairs.map((p) => p.actual));
          return {
            item,
            pairs,
            maxDeficitPct,
            maxDeficitNm,
            minActual,
          };
        }
        return null;
      })
      .filter(Boolean);

    if (candidates.length > 0) {
      // Sort in ascending order of price, then smallest deficit percentage, then spring_qty
      candidates.sort((a, b) => {
        const priceDiff = (a.item.price_inr || 0) - (b.item.price_inr || 0);
        if (priceDiff !== 0) return priceDiff;
        if (a.maxDeficitPct !== b.maxDeficitPct) return a.maxDeficitPct - b.maxDeficitPct;
        return (a.item.spring_qty || 0) - (b.item.spring_qty || 0);
      });

      const best = candidates[0];
      alternativeMatch = best.item;
      altPairs = best.pairs;
      diffPercentage = best.maxDeficitPct;
      diffTorque = best.maxDeficitNm;
      lowerTorque = best.minActual;
    }
  }

  let stdTorque = 0;
  let stdPairs = null;
  if (standardMatch) {
    stdPairs = getSingleActingTorquePairs(standardMatch, pressureKey, failPosition, isFourTorqueMode, torques, valveType);
    const activeStd = (stdPairs || []).filter((p) => p.required > 0);
    stdTorque = activeStd.length > 0
      ? Math.min(...activeStd.map((p) => p.actual))
      : (standardMatch?.air_pressure_bar?.[pressureKey]?.start || 0);
  }

  return {
    standardMatch,
    alternativeMatch,
    altPairs,
    stdPairs,
    diffPercentage: Number(diffPercentage.toFixed(2)),
    diffTorque: Number(diffTorque.toFixed(1)),
    lowerTorque,
    standardTorque: stdTorque,
  };
};

export default function PneumaticActuators({ onSave, editProduct, onCancel, defaultDiscount = 0, defaultAccessoriesDiscount = 0 }) {

  // ========== DATABASE DATA ==========
  const [dbDaData, setDbDaData] = useState([]);
  const [dbSaData, setDbSaData] = useState([]);
  const [dbAccessories, setDbAccessories] = useState([]);
  const [isLoadingData, setIsLoadingData] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoadingData(true);
        const [daRes, saRes, accRes] = await Promise.all([
          fetch('/api/actuator-prices'),
          fetch('/api/actuator-prices-sa'),
          fetch('/api/accessory-prices')
        ]);
        const daJson = await daRes.json();
        const saJson = await saRes.json();
        const accJson = await accRes.json();

        if (daJson.success) setDbDaData(daJson.data);
        if (saJson.success) setDbSaData(saJson.data);
        if (accJson.success) setDbAccessories(accJson.data);
      } catch (err) {
        console.error('Failed to fetch data', err);
      } finally {
        setIsLoadingData(false);
      }
    };
    fetchData();
  }, []);

  // ========== INPUT FIELDS (User entries) ==========
  const [valveType, setValveType] = useState("Ball Valve");
  const [size, setSize] = useState("");
  const [tagNo, setTagNo] = useState("");
  const [isoMounting, setIsoMounting] = useState("None");
  const [shaftProfile, setShaftProfile] = useState("Double Square");
  const [inputTorqueWOFOS, setInputTorqueWOFOS] = useState("");
  const [inputTorqueWithFOSManual, setInputTorqueWithFOSManual] = useState("");
  const [torqueEntryMode, setTorqueEntryMode] = useState("wo_fos"); // 'wo_fos' | 'with_fos'
  const [useFourTorques, setUseFourTorques] = useState(false);
  const [torqueBTO, setTorqueBTO] = useState("");
  const [torqueETO, setTorqueETO] = useState("");
  const [torqueBTC, setTorqueBTC] = useState("");
  const [torqueETC, setTorqueETC] = useState("");
  const [factorOfSafety, setFactorOfSafety] = useState("30%");
  const [airPressure, setAirPressure] = useState("2");
  const [failPosition, setFailPosition] = useState("Fail Last - Double Acting");
  const [actuatorSeries, setActuatorSeries] = useState("ZRC");
  const [quantity, setQuantity] = useState(1);
  const [discount, setDiscount] = useState(defaultDiscount);
  const [afrDiscount, setAfrDiscount] = useState(defaultAccessoriesDiscount);
  const [lsDiscount, setLsDiscount] = useState(defaultAccessoriesDiscount);
  const [sovDiscount, setSovDiscount] = useState(defaultAccessoriesDiscount);
  const [qevDiscount, setQevDiscount] = useState(defaultAccessoriesDiscount);
  const [scDiscount, setScDiscount] = useState(defaultAccessoriesDiscount);

  // Sync with master discount when defaultDiscount changes (unless editing an existing product)
  useEffect(() => {
    if (!editProduct) {
      setDiscount(defaultDiscount);
    }
  }, [defaultDiscount, editProduct]);

  useEffect(() => {
    if (!editProduct) {
      setAfrDiscount(defaultAccessoriesDiscount);
      setLsDiscount(defaultAccessoriesDiscount);
      setSovDiscount(defaultAccessoriesDiscount);
      setQevDiscount(defaultAccessoriesDiscount);
      setScDiscount(defaultAccessoriesDiscount);
    }
  }, [defaultAccessoriesDiscount, editProduct]);

  // Accessories selections
  const [accessoriesAFR, setAccessoriesAFR] = useState("");
  const [accessoriesLS, setAccessoriesLS] = useState("");
  const [accessoriesSOV, setAccessoriesSOV] = useState("");
  const [accessoriesQEV, setAccessoriesQEV] = useState("");
  const [accessoriesSC, setAccessoriesSC] = useState("");

  // ========== OUTPUT FIELDS (editable, initially set by formulas) ==========
  const [outputProduct, setOutputProduct] = useState("Pneumatic Actuator");
  const [outputType, setOutputType] = useState("");
  const [outputTorque, setOutputTorque] = useState(0);
  const [outputActualFOS, setOutputActualFOS] = useState(0);
  const [outputSpringQty, setOutputSpringQty] = useState("-");
  const [outputModel, setOutputModel] = useState("");
  const [outputMaterial, setOutputMaterial] = useState("Extruded aluminum");
  const [outputMountingStandard, setOutputMountingStandard] = useState("");
  const [outputDriveType, setOutputDriveType] = useState("");
  const [outputTempRange, setOutputTempRange] = useState("T: -20°C to +80°C (Standard)");
  const [outputProtection, setOutputProtection] = useState("Hard Anodized");
  const [outputTravelAdjust, setOutputTravelAdjust] = useState("Have adjustment range of ±5° for the rotation at 0° and 90°");
  const [outputOperationPrinciple, setOutputOperationPrinciple] = useState("");
  const [outputOperatingMedia, setOutputOperatingMedia] = useState("Dry or lubricated air, or non-corrosive gases. Max particle diameter 30μm");
  const [outputAirPortConnections, setOutputAirPortConnections] = useState("");
  const [outputDrawingNumber, setOutputDrawingNumber] = useState("");
  const [outputActuatorUnitPrice, setOutputActuatorUnitPrice] = useState(0);
  const [outputAdaptorPrice, setOutputAdaptorPrice] = useState(0);

  // ========== DERIVED VALUES from inputs (used in formulas) ==========
  const safetyFactorNum = parseFloat(factorOfSafety) / 100;
  const airPressureNum = parseFloat(airPressure);
  const adaptorRequired = shaftProfile !== "Double Square" ? "Yes" : "No";
  const actuatorType = (failPosition === "Fail Last - Double Acting" || failPosition === "Fail Stay - Double Acting") ? "Double Acting (DA)" : "Single Acting (SA)";
  const isFourTorqueMode = actuatorType === "Single Acting (SA)" && useFourTorques;

  const singleTorqueNum = torqueEntryMode === "with_fos"
    ? (inputTorqueWithFOSManual === "" ? 0 : (parseFloat(inputTorqueWithFOSManual) || 0) / (1 + safetyFactorNum))
    : (parseFloat(inputTorqueWOFOS) || 0);
  const singleTorqueWithFOS = torqueEntryMode === "with_fos"
    ? (parseFloat(inputTorqueWithFOSManual) || 0)
    : singleTorqueNum * (1 + safetyFactorNum);

  const btoNum = parseFloat(torqueBTO) || 0;
  const etoNum = parseFloat(torqueETO) || 0;
  const btcNum = parseFloat(torqueBTC) || 0;
  const etcNum = parseFloat(torqueETC) || 0;

  const btoWithFOS = btoNum * (1 + safetyFactorNum);
  const etoWithFOS = etoNum * (1 + safetyFactorNum);
  const btcWithFOS = btcNum * (1 + safetyFactorNum);
  const etcWithFOS = etcNum * (1 + safetyFactorNum);

  const inputTorqueNum = isFourTorqueMode
    ? Math.max(btoNum, etoNum, btcNum, etcNum)
    : singleTorqueNum;
  const inputTorqueWithFOS = isFourTorqueMode
    ? Math.max(btoWithFOS, etoWithFOS, btcWithFOS, etcWithFOS)
    : singleTorqueWithFOS;

  // ========== ACTUATOR SELECTION & 10% ALTERNATIVE LOGIC ==========
  const [selectedModelChoice, setSelectedModelChoice] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmingLowModel, setConfirmingLowModel] = useState(false);
  const [lastPromptedKey, setLastPromptedKey] = useState("");

  const matchResult = useMemo(() => {
    if (actuatorType === "Double Acting (DA)") {
      const selectedDaData = (dbDaData || []).filter(item => item?.series === `${actuatorSeries}_DA` || item?.series === actuatorSeries);
      return getDoubleActingMatchWithAlternative(
        singleTorqueWithFOS,
        airPressureNum,
        selectedDaData
      );
    } else if (actuatorType === "Single Acting (SA)") {
      const selectedSaData = (dbSaData || []).filter(item => item?.series === `${actuatorSeries}_SA` || item?.series === actuatorSeries);
      const torques = isFourTorqueMode
        ? { bto: btoWithFOS, eto: etoWithFOS, btc: btcWithFOS, etc: etcWithFOS }
        : { single: singleTorqueWithFOS, singleWithoutFOS: singleTorqueNum };
      return getSingleActingMatchWithAlternative(
        torques,
        airPressureNum,
        selectedSaData,
        failPosition,
        isFourTorqueMode,
        valveType
      );
    }
    return null;
  }, [
    actuatorType,
    actuatorSeries,
    failPosition,
    valveType,
    isFourTorqueMode,
    singleTorqueWithFOS,
    singleTorqueNum,
    btoWithFOS,
    etoWithFOS,
    btcWithFOS,
    etcWithFOS,
    airPressureNum,
    dbDaData,
    dbSaData
  ]);

  const standardMatch = matchResult?.standardMatch || null;
  const alternativeMatch = matchResult?.alternativeMatch || null;
  const hasAlternative = Boolean(alternativeMatch);

  // Track unique torque configuration to prompt user once per torque input
  const currentTorqueKey = isFourTorqueMode
    ? `4T_${btoWithFOS.toFixed(1)}_${etoWithFOS.toFixed(1)}_${btcWithFOS.toFixed(1)}_${etcWithFOS.toFixed(1)}_${airPressureNum}_${failPosition}_${actuatorSeries}_${alternativeMatch?.model || 'none'}_${alternativeMatch?.spring_qty || ''}`
    : `1T_${singleTorqueWithFOS.toFixed(1)}_${singleTorqueNum.toFixed(1)}_${valveType}_${airPressureNum}_${failPosition}_${actuatorSeries}_${alternativeMatch?.model || 'none'}_${alternativeMatch?.spring_qty || ''}`;

  useEffect(() => {
    if (lastPromptedKey !== currentTorqueKey) {
      setConfirmingLowModel(false);
      setLastPromptedKey(currentTorqueKey);
      setSelectedModelChoice(null); // Reset manual choice when inputs change
    }
  }, [currentTorqueKey, lastPromptedKey]);

  // The model in effect: user's manual modal choice or standard formula match
  const effectiveMatch = selectedModelChoice || standardMatch;
  const isUsingAlternativeModel = Boolean(
    hasAlternative &&
    alternativeMatch &&
    effectiveMatch &&
    effectiveMatch.model === alternativeMatch.model &&
    (effectiveMatch.spring_qty ?? null) === (alternativeMatch.spring_qty ?? null)
  );

  // ========== RECALCULATE FUNCTION (sets all output fields from formulas) ==========
  const recalculateOutputs = useCallback(() => {
    // Type
    const newType = actuatorType;
    setOutputType(newType);

    // Output Torque
    let newOutputTorque = 0;

    if (effectiveMatch) {
      if (actuatorType === "Double Acting (DA)") {
        newOutputTorque =
          effectiveMatch?.torque_nm?.[String(airPressureNum)] || 0;
      } else if (actuatorType === "Single Acting (SA)") {
        newOutputTorque =
          effectiveMatch?.air_pressure_bar?.[String(airPressureNum)]?.start || 0;
      }
    }

    setOutputTorque(newOutputTorque);

    // Actual FOS
    let newActualFOS = 0;

    if (inputTorqueNum !== 0) {
      newActualFOS = Number(
        (((newOutputTorque - inputTorqueNum) / inputTorqueNum) * 100).toFixed(1)
      );
    }

    setOutputActualFOS(newActualFOS);

    // Spring Qty
    if (actuatorType === "Double Acting (DA)") {
      setOutputSpringQty("-");
    } else {
      setOutputSpringQty(effectiveMatch?.spring_qty || "");
    }

    // Model & Metadata
    const matchData = effectiveMatch;
    setOutputModel(effectiveMatch?.model || "");

    // Metadata directly from the database schema
    setOutputMountingStandard(matchData?.mounting || "");
    setOutputDriveType(matchData?.drive_type || "");
    setOutputAirPortConnections(matchData?.air_port_connections || "");
    setOutputDrawingNumber(matchData?.drawing_no || "");

    // Actuator Unit Price
    setOutputActuatorUnitPrice(matchData?.price_inr || 0);

    // Adaptor Price
    let newAdaptorPrice = 0;
    if (adaptorRequired === "Yes") {
      newAdaptorPrice = matchData?.adaptor_price_inr || 0;
    }
    setOutputAdaptorPrice(newAdaptorPrice);

    // Operation Principle
    setOutputOperationPrinciple(
      (failPosition === "Fail Last - Double Acting" || failPosition === "Fail Stay - Double Acting")
        ? "Air-to-open and air-to-close (Double Acting)"
        : failPosition === "Fail Open - Single Acting"
          ? "Spring-to-open and air-to-close (Single Acting)"
          : failPosition === "Fail Close - Single Acting"
            ? "Air-to-open and spring-to-close (Single Acting)"
            : ""
    );

    // Product is fixed
    setOutputProduct("Pneumatic Actuator");
  }, [actuatorType, effectiveMatch, airPressureNum, inputTorqueNum, adaptorRequired, valveType, failPosition]);

  // Recalculate whenever inputs that affect formulas change
  useEffect(() => {
    recalculateOutputs();
  }, [recalculateOutputs]);

  // ========== ACCESSORIES PRICES ==========
  const afrPrice = useMemo(() => {
    const found = dbAccessories.find((acc) => acc.model === accessoriesAFR);
    return found?.price_inr || 0;
  }, [accessoriesAFR, dbAccessories]);
  const lsPrice = useMemo(() => {
    const found = dbAccessories.find((acc) => acc.model === accessoriesLS);
    return found?.price_inr || 0;
  }, [accessoriesLS, dbAccessories]);
  const sovPrice = useMemo(() => {
    const found = dbAccessories.find((acc) => acc.model === accessoriesSOV);
    return found?.price_inr || 0;
  }, [accessoriesSOV, dbAccessories]);
  const qevPrice = useMemo(() => {
    const found = dbAccessories.find((acc) => acc.model === accessoriesQEV);
    return found?.price_inr || 0;
  }, [accessoriesQEV, dbAccessories]);
  const scPrice = useMemo(() => {
    const found = dbAccessories.find((acc) => acc.model === accessoriesSC);
    return found?.price_inr || 0;
  }, [accessoriesSC, dbAccessories]);

  const afrDiscountAmount = (afrPrice * (parseFloat(afrDiscount) || 0)) / 100;
  const discountedAfrPrice = afrPrice - afrDiscountAmount;

  const lsDiscountAmount = (lsPrice * (parseFloat(lsDiscount) || 0)) / 100;
  const discountedLsPrice = lsPrice - lsDiscountAmount;

  const sovDiscountAmount = (sovPrice * (parseFloat(sovDiscount) || 0)) / 100;
  const discountedSovPrice = sovPrice - sovDiscountAmount;

  const qevDiscountAmount = (qevPrice * (parseFloat(qevDiscount) || 0)) / 100;
  const discountedQevPrice = qevPrice - qevDiscountAmount;

  const scDiscountAmount = (scPrice * (parseFloat(scDiscount) || 0)) / 100;
  const discountedScPrice = scPrice - scDiscountAmount;

  const totalAccessoriesPrice = afrPrice + lsPrice + sovPrice + qevPrice + scPrice;
  const accessoriesDiscountAmount = afrDiscountAmount + lsDiscountAmount + sovDiscountAmount + qevDiscountAmount + scDiscountAmount;
  const discountedAccessoriesPrice = discountedAfrPrice + discountedLsPrice + discountedSovPrice + discountedQevPrice + discountedScPrice;

  const actuatorTotal = outputActuatorUnitPrice + outputAdaptorPrice;
  const actuatorDiscountAmount = (actuatorTotal * (parseFloat(discount) || 0)) / 100;
  const discountedActuatorPrice = actuatorTotal - actuatorDiscountAmount;

  const unitPriceTotal = actuatorTotal + totalAccessoriesPrice;
  const totalDiscountAmount = actuatorDiscountAmount + accessoriesDiscountAmount;
  const discountedUnitPrice = discountedActuatorPrice + discountedAccessoriesPrice;
  const amountInINR = quantity * discountedUnitPrice;

  // Populate from editProduct31
  313
  1
  useEffect(() => {
    if (editProduct && editProduct.productCategory === 'Pneumatic Actuator') {
      setValveType(editProduct.valveType || "Ball Valve");
      setSize(editProduct.size || "");
      setTagNo(editProduct.tagNo || "");
      setIsoMounting(editProduct.isoMounting || "None");
      setShaftProfile(editProduct.shaftProfile || "Double Square");
      setInputTorqueWOFOS(editProduct.inputTorqueWOFOS || "");
      setInputTorqueWithFOSManual("");
      setTorqueEntryMode("wo_fos");
      setUseFourTorques(Boolean(editProduct.useFourTorques));
      setTorqueBTO(editProduct.torqueBTO || "");
      setTorqueETO(editProduct.torqueETO || "");
      setTorqueBTC(editProduct.torqueBTC || "");
      setTorqueETC(editProduct.torqueETC || "");
      setFactorOfSafety(editProduct.factorOfSafety || "30%");
      setAirPressure(editProduct.airPressure || "2");
      setFailPosition(editProduct.failPosition === "Fail Stay - Double Acting" ? "Fail Last - Double Acting" : (editProduct.failPosition || "Fail Last - Double Acting"));
      setActuatorSeries(editProduct.actuatorSeries || "ZRC");
      setQuantity(editProduct.quantity || 1);
      setDiscount(editProduct.discount || 0);
      setAfrDiscount(editProduct.afrDiscount || 0);
      setLsDiscount(editProduct.lsDiscount || 0);
      setSovDiscount(editProduct.sovDiscount || 0);
      setQevDiscount(editProduct.qevDiscount || 0);
      setScDiscount(editProduct.scDiscount || 0);
      setAccessoriesAFR(editProduct.accessoriesAFR || "");
      setAccessoriesLS(editProduct.accessoriesLS || "");
      setAccessoriesSOV(editProduct.accessoriesSOV || "");
      setAccessoriesQEV(editProduct.accessoriesQEV || "");
      setAccessoriesSC(editProduct.accessoriesSC || "");
    }
  }, [editProduct]);

  const addToQuotation = () => {
    const torqueSummary = isFourTorqueMode
      ? `BTO=${btoWithFOS.toFixed(1)}, ETO=${etoWithFOS.toFixed(1)}, BTC=${btcWithFOS.toFixed(1)}, ETC=${etcWithFOS.toFixed(1)}`
      : `${inputTorqueWithFOS.toFixed(1)}`;
    const description = `Model = ${outputModel}\nSize = ${size}\nTorque w/ FOS = ${torqueSummary}\nAir Pressure = ${airPressure}\nActuator Type = ${outputType}\nOperation Principle = ${outputOperationPrinciple}`;

    const newProduct = {
      id: editProduct ? editProduct.id : Date.now(),
      productCategory: 'Pneumatic Actuator',
      description,
      detailsSummary: `Valve: ${valveType}, Size: ${size}\nTorque: ${torqueSummary}, Air: ${airPressure}\nOperation: ${outputOperationPrinciple}`,
      valveType,
      size,
      tagNo,
      isoMounting,
      shaftProfile,
      inputTorqueWOFOS: torqueEntryMode === "with_fos" && !isFourTorqueMode
        ? (inputTorqueWithFOSManual === "" ? "" : singleTorqueNum.toFixed(1))
        : inputTorqueWOFOS,
      useFourTorques: isFourTorqueMode,
      torqueBTO,
      torqueETO,
      torqueBTC,
      torqueETC,
      factorOfSafety,
      airPressure: String(airPressureNum),
      failPosition,
      actuatorSeries,
      quantity,
      discount: parseFloat(discount) || 0,
      afrDiscount: parseFloat(afrDiscount) || 0,
      lsDiscount: parseFloat(lsDiscount) || 0,
      sovDiscount: parseFloat(sovDiscount) || 0,
      qevDiscount: parseFloat(qevDiscount) || 0,
      scDiscount: parseFloat(scDiscount) || 0,
      discountAmount: totalDiscountAmount,
      discountedUnitPrice,
      accessoriesAFR,
      accessoriesLS,
      accessoriesSOV,
      accessoriesQEV,
      accessoriesSC,

      inputTorqueWithFOS: inputTorqueWithFOS.toFixed(1),
      actuatorType: outputType,
      model: outputModel,
      accessories: [accessoriesAFR, accessoriesLS, accessoriesSOV, accessoriesQEV, accessoriesSC].filter(Boolean).join(", "),
      actuatorUnitPrice: outputActuatorUnitPrice,
      adaptorPrice: outputAdaptorPrice,
      totalAccessoriesPrice,
      accessoriesDiscountAmount,
      discountedAccessoriesPrice,
      unitPriceTotal,
      amountInINR,
    };

    onSave(newProduct);

    // Optional: Reset commonly changed fields after adding if not editing
    if (!editProduct) {
      setTagNo("");
      setSize("");
      setInputTorqueWOFOS("");
      setInputTorqueWithFOSManual("");
      setTorqueEntryMode("wo_fos");
      setTorqueBTO("");
      setTorqueETO("");
      setTorqueBTC("");
      setTorqueETC("");
      setDiscount(defaultDiscount);
      setAfrDiscount(defaultAccessoriesDiscount);
      setLsDiscount(defaultAccessoriesDiscount);
      setSovDiscount(defaultAccessoriesDiscount);
      setQevDiscount(defaultAccessoriesDiscount);
      setScDiscount(defaultAccessoriesDiscount);
    }
  };

  // ========== DROPDOWN OPTIONS ==========
  const valveOptions = ["Ball Valve", "Butterfly Valve", "Plug Valve"];
  const isoMountingOptions = ["none", "F03", "F04", "F05", "F07", "F10", "F12", "F14", "F16"];
  const shaftProfileOptions = ["Double Square", "Double D", "Key Way"];
  const safetyOptions = ["20%", "25%", "30%", "40%", "50%", "100%"];
  const airPressureOptions = ["2", "2.5", "3", "3.5 ", "4", "4.5", "5", "5.5", "6", "8"];
  const failPositionOptions = ["Fail Open - Single Acting", "Fail Close - Single Acting", "Fail Last - Double Acting"];
  const actuatorSeriesOptions = ["ZRA", "ZRB", "ZRC", "ZRD"];
  const accessoriesAFROptions = ["", "ZOFR", "ZOFR-02-S3RP0", "ZOFR-02-D3RP0", "ZOFR-01-S3RP0", "ZOFR-01-D3RP0", "ZOFR-02-S3RP0F", "ZOFR-02-D3RP0F"];
  const accessoriesLSOptions = ["", "ZLS100P2", "ZLS210M2", "ZLS 220", "ZLS230", "ZLS500M4", "ZLS500M2", "ZLS910P2", "ZLS910M2"];
  const accessoriesSOVOptions = ["", "ZLV31030A + ZOFR Mini", "ZLV310F3C0A", "ZLV610F3C0B", "ZLV320F3C0D", "ZLV310F02C0D", "ZLV320F02C0D", "ZLV310F3C5"];
  const accessoriesQEVOptions = ["", "ZLQE-02"];
  const accessoriesSCOptions = ["", "ZSCDA-N", "ZSCSR-N"];

  // Styling Variables
  const selectClass = "appearance-none w-full bg-gray-50 border border-gray-200 text-gray-700 py-2.5 px-4 pr-8 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all text-sm";
  const inputClass = "w-full bg-gray-50 border border-gray-200 text-gray-700 py-2.5 px-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all text-sm";
  const readOnlyClass = "w-full bg-gray-100 border border-gray-200 text-gray-500 py-2.5 px-4 rounded-xl cursor-not-allowed font-medium text-sm";
  const labelClass = "block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wide";

  return (
    <div className="bg-transparent font-sans">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* LEFT: Input Form */}
        <div className="xl:col-span-7 space-y-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <Settings className="w-5 h-5 text-blue-600" />
                <h2 className="text-xl font-bold text-gray-800">Product Details</h2>
              </div>
              {editProduct && (
                <span className="px-3 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded-full">
                  Editing Mode
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
              <div>
                <label className={labelClass}>Valve Type</label>
                <div className="relative">
                  <select value={valveType} onChange={(e) => setValveType(e.target.value)} className={selectClass}>
                    {valveOptions.map(opt => <option key={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className={labelClass}>Size</label>
                <input type="number" value={size} onChange={(e) => setSize(e.target.value)} className={inputClass} placeholder="e.g. 100" />
              </div>

              <div>
                <label className={labelClass}>Tag no</label>
                <input type="text" value={tagNo} onChange={(e) => setTagNo(e.target.value)} className={inputClass} placeholder="e.g. TAG-001" />
              </div>

              <div>
                <label className={labelClass}>ISO Mounting & Size</label>
                <div className="relative">
                  <select value={isoMounting} onChange={(e) => setIsoMounting(e.target.value)} className={selectClass}>
                    {isoMountingOptions.map(opt => <option key={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className={labelClass}>Shaft Profile</label>
                <div className="relative">
                  <select value={shaftProfile} onChange={(e) => setShaftProfile(e.target.value)} className={selectClass}>
                    {shaftProfileOptions.map(opt => <option key={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className={labelClass}>Adaptor (Required?)</label>
                <input type="text" value={adaptorRequired} readOnly className={readOnlyClass} />
              </div>
              <div>
                <label className={labelClass}>Fail Positions</label>
                <div className="relative">
                  <select value={failPosition} onChange={(e) => setFailPosition(e.target.value)} className={selectClass}>
                    {failPositionOptions.map(opt => <option key={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className={labelClass}>Air Pressure (Input Bar)</label>
                <div className="relative">
                  <select value={airPressure} onChange={(e) => setAirPressure(e.target.value)} className={selectClass}>
                    {airPressureOptions.map(opt => <option key={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>

              {isFourTorqueMode ? (
                <div className="md:col-span-2 bg-blue-50/40 border border-blue-100 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-gray-700 uppercase tracking-wide">
                      Input Torques (Nm) W/O FOS — Single Acting
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-blue-700 select-none">
                      <input
                        type="checkbox"
                        checked={useFourTorques}
                        onChange={(e) => setUseFourTorques(e.target.checked)}
                        className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      Use 4 Torques (BTO, ETO, BTC, ETC)
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">
                        BTO <span className="text-gray-400 font-normal">({failPosition === "Fail Open - Single Acting" ? "Spring 90" : "Piston 0"})</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={torqueBTO}
                        onChange={(e) => setTorqueBTO(e.target.value)}
                        className={inputClass}
                        placeholder="Break to Open"
                      />
                      <span className="text-[10px] text-gray-500 mt-1 block">w/ FOS: <b>{btoWithFOS.toFixed(1)}</b></span>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">
                        ETO <span className="text-gray-400 font-normal">({failPosition === "Fail Open - Single Acting" ? "Spring 0" : "Piston 90"})</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={torqueETO}
                        onChange={(e) => setTorqueETO(e.target.value)}
                        className={inputClass}
                        placeholder="End to Open"
                      />
                      <span className="text-[10px] text-gray-500 mt-1 block">w/ FOS: <b>{etoWithFOS.toFixed(1)}</b></span>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">
                        BTC <span className="text-gray-400 font-normal">({failPosition === "Fail Open - Single Acting" ? "Piston 0" : "Spring 90"})</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={torqueBTC}
                        onChange={(e) => setTorqueBTC(e.target.value)}
                        className={inputClass}
                        placeholder="Break to Close"
                      />
                      <span className="text-[10px] text-gray-500 mt-1 block">w/ FOS: <b>{btcWithFOS.toFixed(1)}</b></span>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">
                        ETC <span className="text-gray-400 font-normal">({failPosition === "Fail Open - Single Acting" ? "Piston 90" : "Spring 0"})</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={torqueETC}
                        onChange={(e) => setTorqueETC(e.target.value)}
                        className={inputClass}
                        placeholder="End to Close"
                      />
                      <span className="text-[10px] text-gray-500 mt-1 block">w/ FOS: <b>{etcWithFOS.toFixed(1)}</b></span>
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide">Input Torque (Nm) W/O FOS</label>
                    {actuatorType === "Single Acting (SA)" && (
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-blue-600 hover:text-blue-700 select-none">
                        <input
                          type="checkbox"
                          checked={useFourTorques}
                          onChange={(e) => setUseFourTorques(e.target.checked)}
                          className="w-3.5 h-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        4 Torques
                      </label>
                    )}
                  </div>
                  <input
                    type="number"
                    step="any"
                    value={
                      torqueEntryMode === "with_fos"
                        ? (inputTorqueWithFOSManual === "" ? "" : singleTorqueNum.toFixed(1))
                        : inputTorqueWOFOS
                    }
                    onChange={(e) => {
                      setTorqueEntryMode("wo_fos");
                      setInputTorqueWOFOS(e.target.value);
                    }}
                    className={inputClass}
                    placeholder="0.00"
                  />
                </div>
              )}

              <div>
                <label className={labelClass}>Factor of Safety</label>
                <div className="relative">
                  <select value={factorOfSafety} onChange={(e) => setFactorOfSafety(e.target.value)} className={selectClass}>
                    {safetyOptions.map(opt => <option key={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className={labelClass}>Input Torque (Nm) With FOS</label>
                {isFourTorqueMode ? (
                  <input
                    type="text"
                    value={`${inputTorqueWithFOS.toFixed(1)} (Max)`}
                    readOnly
                    className={readOnlyClass}
                  />
                ) : (
                  <input
                    type="number"
                    step="any"
                    value={
                      torqueEntryMode === "with_fos"
                        ? inputTorqueWithFOSManual
                        : (inputTorqueWOFOS === "" ? "" : singleTorqueWithFOS.toFixed(1))
                    }
                    onChange={(e) => {
                      setTorqueEntryMode("with_fos");
                      setInputTorqueWithFOSManual(e.target.value);
                    }}
                    className={inputClass}
                    placeholder="0.00"
                  />
                )}
              </div>

              <div>
                <label className={labelClass}>Actuator Series</label>
                <div className="relative">
                  <select value={actuatorSeries} onChange={(e) => setActuatorSeries(e.target.value)} className={selectClass}>
                    {actuatorSeriesOptions.map(opt => <option key={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className={labelClass}>Quantity</label>
                <input type="number" min="1" value={quantity} onChange={(e) => setQuantity(parseInt(e.target.value) || 1)} className={inputClass} />
              </div>

              <div>
                <label className={labelClass}>Actuator Discount (%)</label>
                <input type="number" min="0" step="any" value={discount} onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)} className={inputClass} placeholder="0" />
              </div>
            </div>

            {/* 10% TOLERANCE NOTIFICATION BANNER */}
            {hasAlternative && alternativeMatch && (
              <div className="mt-5 bg-gradient-to-r from-amber-50 to-emerald-50 border border-amber-200 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-start sm:items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-amber-100 text-amber-700 shrink-0 mt-0.5 sm:mt-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-semibold text-gray-900">
                      {standardMatch ? "Alternative Model Available:" : "Closest Model Within 10% Tolerance:"}
                    </span>{" "}
                    <span className="text-gray-700">
                      <strong>{alternativeMatch.model}{alternativeMatch.spring_qty ? ` (${alternativeMatch.spring_qty} Spr)` : ""}</strong> ({matchResult.lowerTorque} Nm) is within <strong>{matchResult.diffPercentage}%</strong> of required torque ({inputTorqueWithFOS.toFixed(1)} Nm).
                    </span>
                    <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                      {effectiveMatch ? (
                        <>
                          Selected: <strong>{effectiveMatch.model}{effectiveMatch.spring_qty ? ` (${effectiveMatch.spring_qty} Spr)` : ""}</strong> {isUsingAlternativeModel ? "— Lower Torque Option" : "— Standard Match"}
                        </>
                      ) : (
                        <span className="text-amber-700">No model meets 100% FOS torque — click to review &amp; confirm this option</span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { setConfirmingLowModel(false); setIsModalOpen(true); }}
                  className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg shrink-0 shadow-sm transition-all text-xs"
                >
                  {standardMatch ? "Compare & Choose" : "Review & Choose"}
                </button>
              </div>
            )}

            {/* Accessories */}
            <div className="mt-8 border border-gray-100 rounded-2xl p-5 bg-gray-50/50">
              <div className="flex items-center gap-2 mb-4">
                <PackagePlus className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-gray-800">Accessories</h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* AFR */}
                <div className="bg-white p-3 rounded-xl border border-gray-100 shadow-sm">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 block">AFR</label>
                  <div className="relative mb-2">
                    <select value={accessoriesAFR} onChange={(e) => setAccessoriesAFR(e.target.value)} className="appearance-none w-full bg-gray-50 border border-gray-200 text-gray-700 py-2 px-3 pr-8 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/50 text-sm transition-all">
                      {accessoriesAFROptions.map((opt) => (
                        <option key={opt}>{opt || "None"}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-2.5 top-2.5 w-4 h-4 text-gray-400 pointer-events-none" />
                  </div>
                  <div className="flex justify-between items-center mt-2">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-gray-500 font-medium">Disc%</span>
                      <input type="number" min="0" step="any" value={afrDiscount} onChange={(e) => setAfrDiscount(parseFloat(e.target.value) || 0)} className="w-14 bg-gray-50 border border-gray-200 text-gray-700 py-1 px-1.5 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 text-center" placeholder="0" />
                    </div>
                    <div className="text-right text-indigo-600 font-semibold text-sm">₹ {discountedAfrPrice.toFixed(2)}</div>
                  </div>
                </div>

                {/* LS */}
                <div className="bg-white p-3 rounded-xl border border-gray-100 shadow-sm">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 block">LS</label>
                  <div className="relative mb-2">
                    <select value={accessoriesLS} onChange={(e) => setAccessoriesLS(e.target.value)} className="appearance-none w-full bg-gray-50 border border-gray-200 text-gray-700 py-2 px-3 pr-8 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/50 text-sm transition-all">
                      {accessoriesLSOptions.map((opt) => (
                        <option key={opt}>{opt || "None"}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-2.5 top-2.5 w-4 h-4 text-gray-400 pointer-events-none" />
                  </div>
                  <div className="flex justify-between items-center mt-2">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-gray-500 font-medium">Disc%</span>
                      <input type="number" min="0" step="any" value={lsDiscount} onChange={(e) => setLsDiscount(parseFloat(e.target.value) || 0)} className="w-14 bg-gray-50 border border-gray-200 text-gray-700 py-1 px-1.5 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 text-center" placeholder="0" />
                    </div>
                    <div className="text-right text-indigo-600 font-semibold text-sm">₹ {discountedLsPrice.toFixed(2)}</div>
                  </div>
                </div>

                {/* SOV */}
                <div className="bg-white p-3 rounded-xl border border-gray-100 shadow-sm">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 block">SOV</label>
                  <div className="relative mb-2">
                    <select value={accessoriesSOV} onChange={(e) => setAccessoriesSOV(e.target.value)} className="appearance-none w-full bg-gray-50 border border-gray-200 text-gray-700 py-2 px-3 pr-8 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/50 text-sm transition-all">
                      {accessoriesSOVOptions.map((opt) => (
                        <option key={opt}>{opt || "None"}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-2.5 top-2.5 w-4 h-4 text-gray-400 pointer-events-none" />
                  </div>
                  <div className="flex justify-between items-center mt-2">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-gray-500 font-medium">Disc%</span>
                      <input type="number" min="0" step="any" value={sovDiscount} onChange={(e) => setSovDiscount(parseFloat(e.target.value) || 0)} className="w-14 bg-gray-50 border border-gray-200 text-gray-700 py-1 px-1.5 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 text-center" placeholder="0" />
                    </div>
                    <div className="text-right text-indigo-600 font-semibold text-sm">₹ {discountedSovPrice.toFixed(2)}</div>
                  </div>
                </div>

                {/* QEV */}
                <div className="bg-white p-3 rounded-xl border border-gray-100 shadow-sm">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 block">QEV</label>
                  <div className="relative mb-2">
                    <select value={accessoriesQEV} onChange={(e) => setAccessoriesQEV(e.target.value)} className="appearance-none w-full bg-gray-50 border border-gray-200 text-gray-700 py-2 px-3 pr-8 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/50 text-sm transition-all">
                      {accessoriesQEVOptions.map((opt) => (
                        <option key={opt}>{opt || "None"}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-2.5 top-2.5 w-4 h-4 text-gray-400 pointer-events-none" />
                  </div>
                  <div className="flex justify-between items-center mt-2">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-gray-500 font-medium">Disc%</span>
                      <input type="number" min="0" step="any" value={qevDiscount} onChange={(e) => setQevDiscount(parseFloat(e.target.value) || 0)} className="w-14 bg-gray-50 border border-gray-200 text-gray-700 py-1 px-1.5 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 text-center" placeholder="0" />
                    </div>
                    <div className="text-right text-indigo-600 font-semibold text-sm">₹ {discountedQevPrice.toFixed(2)}</div>
                  </div>
                </div>

                {/* SC */}
                <div className="bg-white p-3 rounded-xl border border-gray-100 shadow-sm">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 block">SC</label>
                  <div className="relative mb-2">
                    <select value={accessoriesSC} onChange={(e) => setAccessoriesSC(e.target.value)} className="appearance-none w-full bg-gray-50 border border-gray-200 text-gray-700 py-2 px-3 pr-8 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/50 text-sm transition-all">
                      {accessoriesSCOptions.map((opt) => (
                        <option key={opt}>{opt || "None"}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-2.5 top-2.5 w-4 h-4 text-gray-400 pointer-events-none" />
                  </div>
                  <div className="flex justify-between items-center mt-2">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-gray-500 font-medium">Disc%</span>
                      <input type="number" min="0" step="any" value={scDiscount} onChange={(e) => setScDiscount(parseFloat(e.target.value) || 0)} className="w-14 bg-gray-50 border border-gray-200 text-gray-700 py-1 px-1.5 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 text-center" placeholder="0" />
                    </div>
                    <div className="text-right text-indigo-600 font-semibold text-sm">₹ {discountedScPrice.toFixed(2)}</div>
                  </div>
                </div>
              </div>

              {/* Total */}
              <div className="mt-5 space-y-2">
                <div className="flex justify-between items-center bg-white border border-gray-100 rounded-xl p-3 shadow-sm">
                  <span className="font-semibold text-gray-700">Accessories Subtotal</span>
                  <span className="font-bold text-indigo-600">₹ {totalAccessoriesPrice.toFixed(2)}</span>
                </div>
                {accessoriesDiscountAmount > 0 && (
                  <>
                    <div className="flex justify-between items-center bg-white border border-gray-100 rounded-xl p-3 shadow-sm">
                      <span className="font-medium text-gray-600">Total Accessories Discount</span>
                      <span className="font-semibold text-red-500">- ₹ {accessoriesDiscountAmount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between items-center bg-indigo-50 border border-indigo-100 rounded-xl p-3 shadow-sm">
                      <span className="font-bold text-indigo-800">Discounted Accessories Total</span>
                      <span className="font-bold text-indigo-600">₹ {discountedAccessoriesPrice.toFixed(2)}</span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 mt-8">
              <button onClick={recalculateOutputs} className="flex-1 flex items-center justify-center gap-2 bg-gray-100 text-gray-700 font-semibold py-3 px-3 rounded-xl hover:bg-gray-200 transition-all text-sm">
                <RefreshCw className="w-4 h-4" /> Recalculate Outputs
              </button>
              <button onClick={addToQuotation} className="flex-[2] flex items-center justify-center gap-2 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 shadow-md shadow-blue-600/20 transition-all text-sm">
                {editProduct ? <><CheckCircle2 className="w-5 h-5" /> Save Changes</> : <><Plus className="w-5 h-5" /> Add to Selection</>}
              </button>
              {editProduct && (
                <button onClick={onCancel} className="flex-none flex items-center justify-center bg-white border border-gray-300 text-gray-700 font-semibold py-3 px-3 rounded-xl hover:bg-gray-50 transition-all text-sm">
                  Cancel
                </button>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: Selection Output (Editable Fields) */}
        <div className="xl:col-span-5 space-y-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 sticky top-6">
            <div className="flex items-center gap-2 mb-6">
              <Archive className="w-5 h-5 text-emerald-600" />
              <h2 className="text-xl font-bold text-gray-800">Selection Output</h2>
            </div>

            {isUsingAlternativeModel && (
              <div className="text-xs text-amber-800 bg-amber-50 p-3.5 rounded-xl mb-6 border border-amber-200 font-medium flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">Lower-Torque Model Selected</span>
                  You have selected <strong>{effectiveMatch?.model}{effectiveMatch?.spring_qty ? ` (${effectiveMatch.spring_qty} Springs)` : ""}</strong>, which is <strong>-{matchResult?.diffTorque} Nm (-{matchResult?.diffPercentage}%)</strong> below the target FOS torque.
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-sm">
              {[
                { label: "Product", val: outputProduct, setter: setOutputProduct },
                { label: "Type", val: outputType, setter: setOutputType },
                { label: "Model", val: outputModel, setter: setOutputModel, isModel: true },
                { label: "Material", val: outputMaterial, setter: setOutputMaterial },
                { label: "Mounting Std", val: outputMountingStandard, setter: setOutputMountingStandard },
                { label: "Drive Type", val: outputDriveType, setter: setOutputDriveType },
                { label: "Protection", val: outputProtection, setter: setOutputProtection },
                { label: "Operation", val: outputOperationPrinciple, setter: setOutputOperationPrinciple },
                { label: "Air Port Conn", val: outputAirPortConnections, setter: setOutputAirPortConnections },
                { label: "Drawing No.", val: outputDrawingNumber, setter: setOutputDrawingNumber },
                { label: "Spring QTY", val: outputSpringQty, setter: setOutputSpringQty },
              ].map((item, idx) => (
                <div key={idx} className="flex flex-col">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-medium text-gray-600 text-xs">{item.label}</label>
                    {item.isModel && hasAlternative && (
                      <button
                        type="button"
                        onClick={() => setIsModalOpen(true)}
                        className="text-[10px] text-indigo-600 hover:text-indigo-800 font-semibold underline flex items-center gap-0.5"
                        title="Compare with 10% alternative"
                      >
                        <Sparkles className="w-3 h-3" /> Compare
                      </button>
                    )}
                  </div>
                  <input type="text" value={item.val} onChange={(e) => item.setter(e.target.value)} className="bg-gray-50 border border-gray-200 p-2 rounded-lg text-gray-800 focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 outline-none transition-all" />
                </div>
              ))}

              <div className="flex flex-col sm:col-span-2">
                <label className="font-medium text-gray-600 text-xs mb-1">Temperature Range</label>
                <input type="text" value={outputTempRange} onChange={(e) => setOutputTempRange(e.target.value)} className="bg-gray-50 border border-gray-200 p-2 rounded-lg text-gray-800 focus:ring-2 focus:ring-emerald-500/50 outline-none transition-all" />
              </div>
              <div className="flex flex-col sm:col-span-2">
                <label className="font-medium text-gray-600 text-xs mb-1">Travel Adjustment</label>
                <input type="text" value={outputTravelAdjust} onChange={(e) => setOutputTravelAdjust(e.target.value)} className="bg-gray-50 border border-gray-200 p-2 rounded-lg text-gray-800 focus:ring-2 focus:ring-emerald-500/50 outline-none transition-all" />
              </div>
              <div className="flex flex-col sm:col-span-2">
                <label className="font-medium text-gray-600 text-xs mb-1">Operating Media</label>
                <input type="text" value={outputOperatingMedia} onChange={(e) => setOutputOperatingMedia(e.target.value)} className="bg-gray-50 border border-gray-200 p-2 rounded-lg text-gray-800 focus:ring-2 focus:ring-emerald-500/50 outline-none transition-all" />
              </div>

              {[
                { label: "Output Torque", val: outputTorque, setter: setOutputTorque },
                { label: "Actual FOS %", val: outputActualFOS, setter: setOutputActualFOS, displayVal: outputActualFOS.toFixed(1), suffix: "%" },
                { label: "Actuator Price", val: outputActuatorUnitPrice, setter: setOutputActuatorUnitPrice, prefix: "₹" },
                { label: "Adaptor Price", val: outputAdaptorPrice, setter: setOutputAdaptorPrice, prefix: "₹" },
              ].map((item, idx) => (
                <div key={idx} className="flex flex-col">
                  <label className="font-medium text-gray-600 text-xs mb-1">{item.label}</label>
                  <div className="relative flex items-center">
                    {item.prefix && <span className="absolute left-3 text-emerald-700 font-bold pointer-events-none">{item.prefix}</span>}
                    <input type="number" step="any" value={item.displayVal ?? item.val} onChange={(e) => item.setter(parseFloat(e.target.value) || 0)} className={`w-full bg-white border border-emerald-200 p-2 rounded-lg font-semibold text-emerald-800 focus:ring-2 focus:ring-emerald-500/50 outline-none transition-all ${item.prefix ? 'pl-8' : ''} ${item.suffix ? 'pr-8' : ''}`} />
                    {item.suffix && <span className="absolute right-3 text-emerald-700 font-bold pointer-events-none">{item.suffix}</span>}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 pt-5 border-t border-gray-100 space-y-3">
              <div className="flex justify-between items-center px-2">
                <span className="font-medium text-gray-600">Accessories Total:</span>
                <span className="font-semibold text-gray-800">₹ {discountedAccessoriesPrice.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center px-2">
                <span className="font-medium text-gray-600">Actuator Total:</span>
                <span className="font-semibold text-gray-800">₹ {discountedActuatorPrice.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center px-2">
                <span className="font-medium text-gray-600">Total Discount:</span>
                <span className="font-semibold text-red-500">- ₹ {totalDiscountAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center px-2">
                <span className="font-medium text-gray-600">Discounted Unit Price:</span>
                <span className="font-semibold text-gray-800">₹ {discountedUnitPrice.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center p-3 bg-emerald-50 rounded-xl border border-emerald-100">
                <span className="font-bold text-emerald-800">Total Amount (INR):</span>
                <span className="font-bold text-emerald-600">₹ {amountInINR.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 10% TOLERANCE MODEL COMPARISON MODAL */}
      {isModalOpen && alternativeMatch && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-gray-100 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 text-white relative">
              <button
                type="button"
                onClick={() => { setIsModalOpen(false); setConfirmingLowModel(false); }}
                className="absolute right-4 top-4 p-1.5 rounded-full  hover:bg-white/30 text-black transition-colors"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-3">
                {/* <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center">
                  <Sparkles className="w-6 h-6 text-amber-200" />
                </div> */}
                <div>
                  <h3 className="text-lg text-black/90 font-bold">Model Comparison (Within 10% Tolerance)</h3>
                  <p className="text-xs text-black/90 mt-0.5">
                    Compare both options and select the preferred model
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5">
              {/* Informative alert box */}
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold block mb-0.5">
                    Required Torque with FOS: {inputTorqueWithFOS.toFixed(1)} Nm (Base: {inputTorqueNum} Nm + {factorOfSafety} FOS)
                  </span>
                  <strong>{alternativeMatch.model}{alternativeMatch.spring_qty ? ` (${alternativeMatch.spring_qty} Springs)` : ""}</strong> is within <strong>{matchResult.diffPercentage}%</strong> (<strong>-{matchResult.diffTorque} Nm</strong>) of the target FOS torque at {airPressure} bar.
                </div>
              </div>

              {confirmingLowModel ? (
                <div className="bg-amber-50/70 border-2 border-amber-300 rounded-2xl p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-base font-bold text-gray-900">
                        Confirm Lower-Torque Model Selection
                      </h4>
                      <p className="text-sm text-gray-700 mt-1">
                        Is it okay to choose <strong>{alternativeMatch.model}{alternativeMatch.spring_qty ? ` (${alternativeMatch.spring_qty} Springs)` : ""}</strong> with a torque difference of{" "}
                        <strong className="text-amber-700">-{matchResult.diffTorque} Nm (-{matchResult.diffPercentage}%)</strong> below the target FOS torque?
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setConfirmingLowModel(false)}
                      className="px-4 py-2.5 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-xl text-xs font-bold transition-all"
                    >
                      Go Back
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedModelChoice(alternativeMatch);
                        setConfirmingLowModel(false);
                        setIsModalOpen(false);
                      }}
                      className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Yes, Confirm {alternativeMatch.model}{alternativeMatch.spring_qty ? ` (${alternativeMatch.spring_qty} Spr)` : ""}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Option 1: Economical / Lower Model */}
                  <div className={`p-5 rounded-2xl border-2 transition-all flex flex-col justify-between ${isUsingAlternativeModel
                      ? "border-emerald-500 bg-emerald-50/40 shadow-sm"
                      : "border-emerald-200 bg-emerald-50/15 hover:border-emerald-400"
                    }`}>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                          Lower Torque Option
                        </span>
                        {standardMatch && standardMatch.price_inr > alternativeMatch.price_inr && (
                          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-md">
                            Save ₹{(standardMatch.price_inr - alternativeMatch.price_inr).toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-baseline gap-2">
                        <h4 className="text-xl font-bold text-gray-900">{alternativeMatch.model}</h4>
                        {alternativeMatch.spring_qty && (
                          <span className="text-xs font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md border border-indigo-100">
                            {alternativeMatch.spring_qty} Springs
                          </span>
                        )}
                      </div>

                      <div className="mt-3 space-y-1.5 text-xs text-gray-600 border-t border-emerald-100 pt-3">
                        {matchResult.altPairs ? (
                          matchResult.altPairs.map((pair, pIdx) => (
                            <div key={pIdx} className="flex justify-between items-center">
                              <span>{pair.label}:</span>
                              <span className={`font-semibold ${pair.actual < pair.required ? "text-amber-700" : "text-gray-800"}`}>
                                {pair.actual} Nm {pair.required > 0 && pair.actual < pair.required ? `(Req: ${pair.required.toFixed(1)})` : ""}
                              </span>
                            </div>
                          ))
                        ) : (
                          <div className="flex justify-between">
                            <span>Torque Output:</span>
                            <span className="font-semibold text-gray-800">{matchResult.lowerTorque} Nm</span>
                          </div>
                        )}
                        <div className="flex justify-between pt-1 border-t border-emerald-100/70">
                          <span>Max Torque Deficit:</span>
                          <span className="font-semibold text-amber-700">-{matchResult.diffTorque} Nm ({matchResult.diffPercentage}%)</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Actual Safety Margin:</span>
                          <span className="font-semibold text-emerald-700">
                            +{(((matchResult.lowerTorque - inputTorqueNum) / inputTorqueNum) * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="flex justify-between text-sm font-bold text-gray-900 pt-1.5 border-t border-emerald-100">
                          <span>Unit Price:</span>
                          <span className="text-emerald-700">₹ {alternativeMatch.price_inr?.toLocaleString('en-IN')}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setConfirmingLowModel(true)}
                      className={`mt-5 w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 ${isUsingAlternativeModel
                          ? "bg-emerald-700 text-white ring-2 ring-emerald-500 ring-offset-2"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white"
                        }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {isUsingAlternativeModel ? "Selected: " : "Choose "} {alternativeMatch.model}{alternativeMatch.spring_qty ? ` (${alternativeMatch.spring_qty} Spr)` : ""}
                    </button>
                  </div>

                  {/* Option 2: Standard Higher Match */}
                  {standardMatch ? (
                    <div className={`p-5 rounded-2xl border-2 transition-all flex flex-col justify-between ${!isUsingAlternativeModel
                        ? "border-indigo-500 bg-indigo-50/40 shadow-sm"
                        : "border-gray-200 bg-gray-50/40 hover:border-gray-300"
                      }`}>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider bg-gray-200 text-gray-700 px-2.5 py-0.5 rounded-full">
                            Standard Higher Match
                          </span>
                        </div>
                        <div className="flex items-baseline gap-2">
                          <h4 className="text-xl font-bold text-gray-900">{standardMatch.model}</h4>
                          {standardMatch.spring_qty && (
                            <span className="text-xs font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md border border-indigo-100">
                              {standardMatch.spring_qty} Springs
                            </span>
                          )}
                        </div>

                        <div className="mt-3 space-y-1.5 text-xs text-gray-600 border-t border-gray-100 pt-3">
                          {matchResult.stdPairs ? (
                            matchResult.stdPairs.map((pair, pIdx) => (
                              <div key={pIdx} className="flex justify-between items-center">
                                <span>{pair.label}:</span>
                                <span className="font-semibold text-gray-800">{pair.actual} Nm</span>
                              </div>
                            ))
                          ) : (
                            <div className="flex justify-between">
                              <span>Torque Output:</span>
                              <span className="font-semibold text-gray-800">{matchResult.standardTorque} Nm</span>
                            </div>
                          )}
                          <div className="flex justify-between pt-1 border-t border-gray-100">
                            <span>Torque Surplus:</span>
                            <span className="font-semibold text-emerald-700">+{(matchResult.standardTorque - inputTorqueWithFOS).toFixed(1)} Nm</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Actual Safety Margin:</span>
                            <span className="font-semibold text-indigo-700">
                              +{(((matchResult.standardTorque - inputTorqueNum) / inputTorqueNum) * 100).toFixed(1)}%
                            </span>
                          </div>
                          <div className="flex justify-between text-sm font-bold text-gray-900 pt-1.5 border-t border-gray-100">
                            <span>Unit Price:</span>
                            <span className="text-gray-900">₹ {standardMatch.price_inr?.toLocaleString('en-IN')}</span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedModelChoice(standardMatch);
                          setConfirmingLowModel(false);
                          setIsModalOpen(false);
                        }}
                        className={`mt-5 w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 ${!isUsingAlternativeModel
                            ? "bg-slate-900 text-white ring-2 ring-slate-700 ring-offset-2"
                            : "bg-gray-800 hover:bg-gray-900 text-white"
                          }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {!isUsingAlternativeModel ? "Selected: " : "Choose "} {standardMatch.model}{standardMatch.spring_qty ? ` (${standardMatch.spring_qty} Spr)` : ""}
                      </button>
                    </div>
                  ) : (
                    <div className="p-5 rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50/50 flex flex-col justify-center items-center text-center space-y-2">
                      <AlertCircle className="w-8 h-8 text-gray-400" />
                      <h4 className="text-sm font-bold text-gray-700">No Full-FOS Match Available</h4>
                      <p className="text-xs text-gray-500">
                        No model in the {actuatorSeries} series meets 100% of the target FOS torque ({inputTorqueWithFOS.toFixed(1)} Nm) at {airPressure} bar. You can confirm the 10% tolerance option on the left or increase air pressure.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
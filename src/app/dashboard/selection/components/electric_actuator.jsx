"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { Plus, RefreshCw, Trash2, Edit2, Settings, Archive, ChevronDown, CheckCircle2, Zap, PackagePlus, FileText, Sparkles, X, AlertCircle } from "lucide-react";
import { useRouter } from "next/navigation";
// Database data will be fetched inside the component

export default function ElectricActuator({ onSave, editProduct, onCancel, defaultDiscount = 0 }) {

  // ========== INPUT FIELDS (User entries) ==========
  const [actuator, setActuator] = useState("ZREQT");
  const [turnType, setTurnType] = useState("Quarter Turn");
  const [operatingType, setOperatingType] = useState("Switch Type");
  const [torque, setTorque] = useState("");
  const [inputTorqueWOFOS, setInputTorqueWOFOS] = useState("");
  const [torqueEntryMode, setTorqueEntryMode] = useState("wo_fos"); // 'wo_fos' | 'with_fos'
  const [factorOfSafety, setFactorOfSafety] = useState("30%");
  const [currentType, setCurrentType] = useState("AC");
  const [acType, setAcType] = useState("Single Phase");
  const [voltage, setVoltage] = useState("");
  const [frequency, setFrequency] = useState("50Hz");

  // NEW FIELDS
  const [enclosureRating, setEnclosureRating] = useState("IP67");
  const [temperature, setTemperature] = useState("");
  const [manualOperation, setManualOperation] = useState("");
  const [torqueSwitch, setTorqueSwitch] = useState("");
  const [limitSwitch, setLimitSwitch] = useState("ON/OFF");
  const [mountingBase, setMountingBase] = useState("");
  const [stemDia, setStemDia] = useState("");
  
  const [quantity, setQuantity] = useState(1);
  const [discount, setDiscount] = useState(defaultDiscount);

  useEffect(() => {
    if (!editProduct) {
      setDiscount(defaultDiscount);
    }
  }, [defaultDiscount, editProduct]);

  // ========== OUTPUT FIELDS ==========
  const [outputProduct, setOutputProduct] = useState("Electric Actuator");
  const [outputModel, setOutputModel] = useState("");
  const [outputTorque, setOutputTorque] = useState(0);
  const [outputVoltage, setOutputVoltage] = useState("");
  const [outputActuatorUnitPrice, setOutputActuatorUnitPrice] = useState(0);
  const [outputUsdPrice, setOutputUsdPrice] = useState(0);

  // ========== DROPDOWN OPTIONS ==========
  const safetyOptions = ["0%","20%", "25%", "30%", "40%", "50%", "100%"];
  const actuatorOptions = ["ZREQT", "ZREQM"];
  const turnTypeOptions = ["Quarter Turn", "Multi Turn"];
  const operatingTypeOptions = ["Switch Type", "Modulating", "Intelligent", "Super Intelligent"];
  const currentTypeOptions = ["AC", "DC"];
  const acTypeOptions = ["Single Phase", "Three Phase"];
  const enclosureOptions = ["IP67", "IP68"];
  const limitSwitchOptions = ["ON/OFF", "SPDT 250V AC 10A"];

  // ========== DATABASE DATA ==========
  const [dbZreqt, setDbZreqt] = useState([]);
  const [dbZreqm, setDbZreqm] = useState([]);
  const [isLoadingData, setIsLoadingData] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoadingData(true);
        const [zreqtRes, zreqmRes] = await Promise.all([
          fetch('/api/zreqt-prices'),
          fetch('/api/zreqm-prices')
        ]);
        const zreqtJson = await zreqtRes.json();
        const zreqmJson = await zreqmRes.json();

        if (zreqtJson.success) setDbZreqt(zreqtJson.data);
        if (zreqmJson.success) setDbZreqm(zreqmJson.data);
      } catch (err) {
        console.error('Failed to fetch data', err);
      } finally {
        setIsLoadingData(false);
      }
    };
    fetchData();
  }, []);

  // SELECT DATABASE DATA
  const selectedJson = useMemo(() => {
    return actuator === "ZREQT" ? dbZreqt : dbZreqm;
  }, [actuator, dbZreqt, dbZreqm]);

  // OPERATING TYPE DATA
  const operationData = useMemo(() => {
    return selectedJson.filter(item => item.category === operatingType) || [];
  }, [selectedJson, operatingType]);

  // UNIQUE TORQUE VALUES
  const torqueOptions = useMemo(() => {
    return [...new Set(operationData.map((item) => item.torque_nm))].sort((a, b) => Number(a) - Number(b));
  }, [operationData]);

  const voltageOptions = useMemo(() => {
    if (currentType === "DC") return ["D C24V"];
    if (currentType === "AC") {
      if (acType === "Single Phase") return ["AC 24V", "AC 110V", "AC 220V"];
      if (acType === "Three Phase") return ["AC 380V", "AC 440V"];
    }
    return [];
  }, [currentType, acType]);

  const frequencyOptions = useMemo(() => {
    return actuator === "ZREQM" ? ["50Hz", "60Hz"] : ["50Hz"];
  }, [actuator]);

  // Dynamic Options for new fields
  const temperatureOptions = useMemo(() => {
    if (actuator === "ZREQM") return ["-25°C to +70°C"];
    return ["-25 oC to + 70oC", "-30 oC to + 70oC", "-40 oC to + 70oC"];
  }, [actuator]);

  const manualOperationOptions = useMemo(() => {
    if (actuator === "ZREQM") {
      if (outputModel === "ZREQM 06" || outputModel === "ZREQM 10" || outputModel === "ZREQM 16" || outputModel === "ZREQM 20" || outputModel === "ZREQM 30" || outputModel === "ZREQM 50" || outputModel === "ZREQM 60") {
        return ["manual clutch", "automatic clutch"];
      } else {
        return ["no clutch"];
      }
    }
    return ["Allen key", "handwheel"];
  }, [actuator]);

  const torqueSwitchOptions = useMemo(() => {
    if (actuator === "ZREQM") {
      if (outputModel === "ZREQM 06" || outputModel === "ZREQM 10") {
        return ["ON/OFF"];
      } else {
        return ["ON/OFF", "SPDT 250V AC 10A"];
      }
    }
    return ["-"];
  }, [actuator]);

  const mountingBaseOptions = useMemo(() => {
    if (actuator === "ZREQM") {
      return [
        "ISO 5211 with F05/F07",
        "ISO 5211 with F07/F10",
        "ISO 5211 with F10/F12",
        "ISO 5211 with F10/F12 /F14",
        "ISO 5211 with F12/F14 /F16",
        "ISO 5211 with F14/F16",
        "ISO 5211 with F16/F25",
        "ISO 5211 with F25/F30"
      ];
    }
    return [
      "ISO 5211 with F03/F05",
      "ISO 5211 with F03/F05/F07",
      "ISO 5211 with F05/F07/F10",
      "ISO 5211 with F07/F10",
      "ISO 5211 with F07/F10/F12",
      "ISO 5211 with F10/F12/F14/F16",
      "ISO 5211 with F14/F16",
      "ISO 5211 with F16/F25"
    ];
  }, [actuator]);

  // Handle cascading clears
  useEffect(() => {
    if (!frequencyOptions.includes(frequency)) setFrequency(frequencyOptions[0] || "");
    if (!temperatureOptions.includes(temperature)) setTemperature(temperatureOptions[0] || "");
    if (!manualOperationOptions.includes(manualOperation)) setManualOperation(manualOperationOptions[0] || "");
    if (!torqueSwitchOptions.includes(torqueSwitch)) setTorqueSwitch(torqueSwitchOptions[0] || "");
    if (!mountingBaseOptions.includes(mountingBase)) setMountingBase(mountingBaseOptions[0] || "");
  }, [actuator, frequencyOptions, frequency, temperatureOptions, manualOperationOptions, torqueSwitchOptions, mountingBaseOptions, temperature, manualOperation, torqueSwitch, mountingBase]);

  // ========== DERIVED TORQUE WITH / WITHOUT FOS ==========
  const safetyFactorNum = parseFloat(factorOfSafety) / 100;
  const inputTorqueNum = torqueEntryMode === "with_fos"
    ? (torque === "" ? 0 : (parseFloat(torque) || 0) / (1 + safetyFactorNum))
    : (parseFloat(inputTorqueWOFOS) || 0);
  const inputTorqueWithFOS = torqueEntryMode === "with_fos"
    ? (parseFloat(torque) || 0)
    : inputTorqueNum * (1 + safetyFactorNum);

  // ACTUATOR MATCHING & 10% ALTERNATIVE LOGIC
  const [selectedModelChoice, setSelectedModelChoice] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmingLowModel, setConfirmingLowModel] = useState(false);
  const [lastPromptedKey, setLastPromptedKey] = useState("");

  const matchResult = useMemo(() => {
    const products = [...operationData].sort((a, b) => {
      const torqueDiff = Number(a.torque_nm) - Number(b.torque_nm);
      if (torqueDiff !== 0) return torqueDiff;
      return Number(a.list_price_inr || 0) - Number(b.list_price_inr || 0);
    });

    if (products.length === 0) {
      return { standardMatch: null, alternativeMatch: null, diffPercentage: 0, diffTorque: 0, lowerTorque: 0, standardTorque: 0 };
    }

    const targetTorque = inputTorqueWithFOS;
    if (targetTorque <= 0) {
      return {
        standardMatch: products[0],
        alternativeMatch: null,
        diffPercentage: 0,
        diffTorque: 0,
        lowerTorque: 0,
        standardTorque: Number(products[0].torque_nm || 0),
      };
    }

    const matchIndex = products.findIndex((item) => Number(item.torque_nm) >= targetTorque);
    const standardMatch = matchIndex !== -1 ? products[matchIndex] : products[products.length - 1];

    let alternativeMatch = null;
    let diffPercentage = 0;
    let diffTorque = 0;
    let lowerTorque = 0;

    if (matchIndex > 0) {
      const candidate = products[matchIndex - 1];
      lowerTorque = Number(candidate.torque_nm || 0);
      if (lowerTorque > 0 && targetTorque > lowerTorque) {
        diffTorque = targetTorque - lowerTorque;
        diffPercentage = (diffTorque / lowerTorque) * 100;
        if (
          diffPercentage <= 10 &&
          (Number(candidate.list_price_inr || 0) <= Number(standardMatch.list_price_inr || 0))
        ) {
          alternativeMatch = candidate;
        }
      }
    }

    return {
      standardMatch,
      alternativeMatch,
      diffPercentage: Number(diffPercentage.toFixed(2)),
      diffTorque: Number(diffTorque.toFixed(1)),
      lowerTorque,
      standardTorque: Number(standardMatch?.torque_nm || 0),
    };
  }, [operationData, inputTorqueWithFOS]);

  const standardMatch = matchResult.standardMatch;
  const alternativeMatch = matchResult.alternativeMatch;
  const hasAlternative = Boolean(alternativeMatch);

  const currentTorqueKey = `${actuator}_${operatingType}_${inputTorqueWithFOS.toFixed(1)}_${alternativeMatch?.model || 'none'}`;

  useEffect(() => {
    if (lastPromptedKey !== currentTorqueKey) {
      setConfirmingLowModel(false);
      setLastPromptedKey(currentTorqueKey);
      setSelectedModelChoice(null);
    }
  }, [currentTorqueKey, lastPromptedKey]);

  const matchedProduct = selectedModelChoice || standardMatch;
  const isUsingAlternativeModel = Boolean(
    hasAlternative &&
    alternativeMatch &&
    matchedProduct &&
    matchedProduct.model === alternativeMatch.model
  );

  // ========== RECALCULATE FUNCTION ==========
  const recalculateOutputs = useCallback(() => {
    if (matchedProduct) {
      setOutputModel(matchedProduct.model || "");
      setOutputTorque(matchedProduct.torque_nm || 0);
      setOutputVoltage(voltage || (matchedProduct.voltage ? matchedProduct.voltage[0] : ""));
      setOutputActuatorUnitPrice(matchedProduct.list_price_inr || 0);
      setOutputUsdPrice(matchedProduct.list_price_usd || 0);
    } else {
      setOutputModel("");
      setOutputTorque(0);
      setOutputVoltage("");
      setOutputActuatorUnitPrice(0);
      setOutputUsdPrice(0);
    }
    setOutputProduct("Electric Actuator");
  }, [matchedProduct, voltage]);

  useEffect(() => {
    recalculateOutputs();
  }, [recalculateOutputs]);

  // ========== PRICING ==========
  const unitPriceTotal = outputActuatorUnitPrice;
  const discountAmount = (unitPriceTotal * (parseFloat(discount) || 0)) / 100;
  const discountedUnitPrice = unitPriceTotal - discountAmount;
  const amountInINR = quantity * discountedUnitPrice;

  // Populate from editProduct
  useEffect(() => {
    if (editProduct && editProduct.productCategory === 'Electric Actuator') {
      setActuator(editProduct.actuator || "ZREQT");
      setTurnType(editProduct.turnType || "Quarter Turn");
      setOperatingType(editProduct.operatingType || "Switch Type");
      setFactorOfSafety(editProduct.factorOfSafety || "30%");
      if (editProduct.inputTorqueWOFOS !== undefined && editProduct.inputTorqueWOFOS !== "") {
        setTorqueEntryMode("wo_fos");
        setInputTorqueWOFOS(editProduct.inputTorqueWOFOS);
        setTorque("");
      } else {
        setTorqueEntryMode("with_fos");
        setTorque(editProduct.torque || "");
        setInputTorqueWOFOS("");
      }
      setCurrentType(editProduct.currentType || "AC");
      setAcType(editProduct.acType || "Single Phase");
      setVoltage(editProduct.voltage || "");
      setFrequency(editProduct.frequency || "50Hz");
      setEnclosureRating(editProduct.enclosureRating || "IP67");
      setTemperature(editProduct.temperature || "");
      setManualOperation(editProduct.manualOperation || "");
      setTorqueSwitch(editProduct.torqueSwitch || "");
      setLimitSwitch(editProduct.limitSwitch || "ON/OFF");
      setMountingBase(editProduct.mountingBase || "");
      setStemDia(editProduct.stemDia || "");
      setQuantity(editProduct.quantity || 1);
      setDiscount(editProduct.discount || 0);
    }
  }, [editProduct]);

  const addToQuotation = () => {
    const torqueWOFOSVal = torqueEntryMode === "with_fos"
      ? (torque === "" ? "" : inputTorqueNum.toFixed(1))
      : inputTorqueWOFOS;
    const torqueWithFOSVal = inputTorqueWithFOS > 0 ? inputTorqueWithFOS.toFixed(1) : "";
    const description = `Model = ${outputModel}\nTorque w/ FOS = ${torqueWithFOSVal || outputTorque} Nm\nOperating Type = ${operatingType}\nVoltage = ${voltage}\nFrequency = ${frequency}\nActuator Type = ${actuator}\nEnclosure Rating = ${enclosureRating}\nTemperature = ${temperature}\nManual Operation = ${manualOperation}\nTorque Switch = ${torqueSwitch}\nLimit Switch = ${limitSwitch}\nMounting Base = ${mountingBase}\nStem Dia = ${stemDia}`;

    const newProduct = {
      id: editProduct ? editProduct.id : Date.now(),
      productCategory: 'Electric Actuator',
      description,
      detailsSummary: `Actuator: ${actuator}, Torque: ${torqueWithFOSVal || outputTorque} Nm\nVoltage: ${voltage}, Freq: ${frequency}`,
      actuator,
      turnType,
      operatingType,
      torque: torqueWithFOSVal,
      inputTorqueWOFOS: torqueWOFOSVal,
      factorOfSafety,
      currentType,
      acType,
      voltage,
      frequency,
      enclosureRating,
      temperature,
      manualOperation,
      torqueSwitch,
      limitSwitch,
      mountingBase,
      stemDia,
      quantity,
      discount: parseFloat(discount) || 0,
      discountAmount,
      discountedUnitPrice,

      productType: outputProduct,
      model: outputModel,
      outputTorque,
      unitPriceTotal,
      amountInINR,
    };

    onSave(newProduct);
    
    if (!editProduct) {
      setDiscount(defaultDiscount);
      setInputTorqueWOFOS("");
      setTorque("");
      setTorqueEntryMode("wo_fos");
      setStemDia("");
    }
  };

  // Styling Variables
  const selectClass = "appearance-none w-full bg-gray-50 border border-gray-200 text-gray-700 py-2.5 px-4 pr-8 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all text-sm";
  const inputClass = "w-full bg-gray-50 border border-gray-200 text-gray-700 py-2.5 px-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all text-sm";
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
                <label className={labelClass}>Electric Actuator</label>
                <div className="relative">
                  <select value={actuator} onChange={(e) => setActuator(e.target.value)} className={selectClass}>
                    {actuatorOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
              
              <div>
                <label className={labelClass}>Type</label>
                <div className="relative">
                  <select value={turnType} onChange={(e) => setTurnType(e.target.value)} className={selectClass}>
                    {turnTypeOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
              
              <div>
                <label className={labelClass}>Operating Type</label>
                <div className="relative">
                  <select value={operatingType} onChange={(e) => setOperatingType(e.target.value)} className={selectClass}>
                    {operatingTypeOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
              
              <div>
                <label className={labelClass}>Input Torque (Nm) W/O FOS</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={
                    torqueEntryMode === "with_fos"
                      ? (torque === "" ? "" : inputTorqueNum.toFixed(1))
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
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={
                    torqueEntryMode === "with_fos"
                      ? torque
                      : (inputTorqueWOFOS === "" ? "" : inputTorqueWithFOS.toFixed(1))
                  }
                  onChange={(e) => {
                    setTorqueEntryMode("with_fos");
                    setTorque(e.target.value);
                  }}
                  className={inputClass}
                  placeholder="0.00"
                />
              </div>
              
              <div>
                <label className={labelClass}>Current Type</label>
                <div className="relative">
                  <select value={currentType} onChange={(e) => { setCurrentType(e.target.value); setVoltage(""); }} className={selectClass}>
                    {currentTypeOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
              
              {currentType === "AC" && (
                <div>
                  <label className={labelClass}>AC Configuration</label>
                  <div className="relative">
                    <select value={acType} onChange={(e) => { setAcType(e.target.value); setVoltage(""); }} className={selectClass}>
                      {acTypeOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                    <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                  </div>
                </div>
              )}
              
              <div>
                <label className={labelClass}>Voltage</label>
                <div className="relative">
                  <select value={voltage} onChange={(e) => setVoltage(e.target.value)} className={selectClass}>
                    {voltageOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
              
              <div>
                <label className={labelClass}>Frequency</label>
                <div className="relative">
                  <select value={frequency} onChange={(e) => setFrequency(e.target.value)} className={selectClass}>
                    {frequencyOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>

              {/* NEW FIELDS */}
              <div>
                <label className={labelClass}>Enclosure Rating</label>
                <div className="relative">
                  <select value={enclosureRating} onChange={(e) => setEnclosureRating(e.target.value)} className={selectClass}>
                    {enclosureOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className={labelClass}>Temperature</label>
                <div className="relative">
                  <select value={temperature} onChange={(e) => setTemperature(e.target.value)} className={selectClass}>
                    {temperatureOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className={labelClass}>Manual Operation</label>
                <div className="relative">
                  <select value={manualOperation} onChange={(e) => setManualOperation(e.target.value)} className={selectClass}>
                    {manualOperationOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
              {actuator == "ZREQM" && (
              <div>
                <label className={labelClass}>Torque Switch</label>
                <div className="relative">
                  <select value={torqueSwitch} onChange={(e) => setTorqueSwitch(e.target.value)} className={selectClass}>
                    {torqueSwitchOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
               )}

              <div>
                <label className={labelClass}>Limit Switch</label>
                <div className="relative">
                  <select value={limitSwitch} onChange={(e) => setLimitSwitch(e.target.value)} className={selectClass}>
                    {limitSwitchOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className={labelClass}>Mounting Base</label>
                <div className="relative">
                  <select value={mountingBase} onChange={(e) => setMountingBase(e.target.value)} className={selectClass}>
                    {mountingBaseOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className={labelClass}>Stem Dia</label>
                <input type="text" value={stemDia} onChange={(e) => setStemDia(e.target.value)} className={inputClass} placeholder="Custom input" />
              </div>

              <div>
                <label className={labelClass}>Quantity</label>
                <input type="number" min="1" value={quantity} onChange={(e) => setQuantity(parseInt(e.target.value) || 1)} className={inputClass} />
              </div>

              <div>
                <label className={labelClass}>Discount (%)</label>
                <input type="number" min="0" step="any" value={discount} onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)} className={inputClass} placeholder="0" />
              </div>
            </div>

            {/* 10% TOLERANCE NOTIFICATION BANNER */}
            {hasAlternative && alternativeMatch && standardMatch && (
              <div className="mt-5 bg-gradient-to-r from-amber-50 to-emerald-50 border border-amber-200 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-start sm:items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-amber-100 text-amber-700 shrink-0 mt-0.5 sm:mt-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-semibold text-gray-900">
                      Alternative Model Available:
                    </span>{" "}
                    <span className="text-gray-700">
                      <strong>{alternativeMatch.model}</strong> ({matchResult.lowerTorque} Nm) is within <strong>{matchResult.diffPercentage}%</strong> of required torque ({inputTorqueWithFOS.toFixed(1)} Nm).
                    </span>
                    <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                      Selected: <strong>{matchedProduct?.model}</strong> {isUsingAlternativeModel ? "— Lower Torque Option" : "— Standard Match"}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { setConfirmingLowModel(false); setIsModalOpen(true); }}
                  className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg shrink-0 shadow-sm transition-all text-xs"
                >
                  Compare & Choose
                </button>
              </div>
            )}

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
                  You have selected <strong>{matchedProduct?.model}</strong>, which is <strong>-{matchResult.diffTorque} Nm (-{matchResult.diffPercentage}%)</strong> below the required torque.
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-sm">
              {[
                { label: "Product", val: outputProduct, setter: setOutputProduct },
                { label: "Model", val: outputModel, setter: setOutputModel, isModel: true },
                { label: "Voltage", val: outputVoltage, setter: setOutputVoltage },
              ].map((item, idx) => (
                <div key={idx} className="flex flex-col">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-medium text-gray-600 text-xs">{item.label}</label>
                    {item.isModel && hasAlternative && (
                      <button
                        type="button"
                        onClick={() => { setConfirmingLowModel(false); setIsModalOpen(true); }}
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
              
              {[
                { label: "Output Torque (Nm)", val: outputTorque, setter: setOutputTorque },
                { label: "Actuator Price (₹)", val: outputActuatorUnitPrice, setter: setOutputActuatorUnitPrice },
                { label: "USD Price ($)", val: outputUsdPrice, setter: setOutputUsdPrice },
              ].map((item, idx) => (
                <div key={idx} className="flex flex-col">
                  <label className="font-medium text-gray-600 text-xs mb-1">{item.label}</label>
                  <input type="number" step="any" value={item.displayVal ?? item.val} onChange={(e) => item.setter(parseFloat(e.target.value) || 0)} className="bg-white border border-emerald-200 p-2 rounded-lg font-semibold text-emerald-800 focus:ring-2 focus:ring-emerald-500/50 outline-none transition-all" />
                </div>
              ))}
            </div>

            <div className="mt-6 pt-5 border-t border-gray-100 space-y-3">
              <div className="flex justify-between items-center px-2">
                <span className="font-medium text-gray-600">Unit Price Total:</span>
                <span className="font-semibold text-gray-800">₹ {unitPriceTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center px-2">
                <span className="font-medium text-gray-600">Discount ({parseFloat(discount) || 0}%):</span>
                <span className="font-semibold text-red-500">- ₹ {discountAmount.toFixed(2)}</span>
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
      {isModalOpen && alternativeMatch && standardMatch && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-gray-100 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 text-white relative">
              <button
                type="button"
                onClick={() => { setIsModalOpen(false); setConfirmingLowModel(false); }}
                className="absolute right-4 top-4 p-1.5 rounded-full bg-black/20 hover:bg-black/30 text-white transition-colors"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-3">
                <div>
                  <h3 className="text-lg text-black/90 font-bold">Model Comparison (Within 10% Tolerance)</h3>
                  <p className="text-xs text-black/90 mt-0.5">
                    Compare both electric actuator options and select your preferred model
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5">
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold block mb-0.5">
                    Required Torque with FOS: {inputTorqueWithFOS.toFixed(1)} Nm (Base: {inputTorqueNum.toFixed(1)} Nm + {factorOfSafety} FOS)
                  </span>
                  <strong>{alternativeMatch.model}</strong> delivers <strong>{matchResult.lowerTorque} Nm</strong>, which is within <strong>{matchResult.diffPercentage}%</strong> (<strong>-{matchResult.diffTorque} Nm</strong>) of your required torque.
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
                        Is it okay to choose <strong>{alternativeMatch.model}</strong> with a torque difference of{" "}
                        <strong className="text-amber-700">-{matchResult.diffTorque} Nm (-{matchResult.diffPercentage}%)</strong> below the required torque?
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
                      Yes, Confirm {alternativeMatch.model}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Option 1: Lower Model */}
                  <div className={`p-5 rounded-2xl border-2 transition-all flex flex-col justify-between ${
                    isUsingAlternativeModel
                      ? "border-emerald-500 bg-emerald-50/40 shadow-sm"
                      : "border-emerald-200 bg-emerald-50/15 hover:border-emerald-400"
                  }`}>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                          Lower Torque Option
                        </span>
                        {(standardMatch.list_price_inr || 0) > (alternativeMatch.list_price_inr || 0) && (
                          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-md">
                            Save ₹{((standardMatch.list_price_inr || 0) - (alternativeMatch.list_price_inr || 0)).toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                      <h4 className="text-xl font-bold text-gray-900">{alternativeMatch.model}</h4>
                      <div className="mt-3 space-y-1.5 text-xs text-gray-600 border-t border-emerald-100 pt-3">
                        <div className="flex justify-between">
                          <span>Torque Output:</span>
                          <span className="font-semibold text-gray-800">{matchResult.lowerTorque} Nm</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Torque Deficit:</span>
                          <span className="font-semibold text-amber-700">-{matchResult.diffTorque} Nm ({matchResult.diffPercentage}%)</span>
                        </div>
                        <div className="flex justify-between text-sm font-bold text-gray-900 pt-1.5 border-t border-emerald-100">
                          <span>Unit Price:</span>
                          <span className="text-emerald-700">₹ {(alternativeMatch.list_price_inr || 0).toLocaleString('en-IN')}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setConfirmingLowModel(true)}
                      className={`mt-5 w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 ${
                        isUsingAlternativeModel
                          ? "bg-emerald-700 text-white ring-2 ring-emerald-500 ring-offset-2"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white"
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {isUsingAlternativeModel ? "Selected: " : "Choose "} {alternativeMatch.model}
                    </button>
                  </div>

                  {/* Option 2: Standard Match */}
                  <div className={`p-5 rounded-2xl border-2 transition-all flex flex-col justify-between ${
                    !isUsingAlternativeModel
                      ? "border-indigo-500 bg-indigo-50/40 shadow-sm"
                      : "border-gray-200 bg-gray-50/40 hover:border-gray-300"
                  }`}>
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-gray-200 text-gray-700 px-2.5 py-0.5 rounded-full">
                          Standard Higher Match
                        </span>
                      </div>
                      <h4 className="text-xl font-bold text-gray-900">{standardMatch.model}</h4>
                      <div className="mt-3 space-y-1.5 text-xs text-gray-600 border-t border-gray-100 pt-3">
                        <div className="flex justify-between">
                          <span>Torque Output:</span>
                          <span className="font-semibold text-gray-800">{matchResult.standardTorque} Nm</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Torque Surplus:</span>
                          <span className="font-semibold text-emerald-700">+{(matchResult.standardTorque - inputTorqueWithFOS).toFixed(1)} Nm</span>
                        </div>
                        <div className="flex justify-between text-sm font-bold text-gray-900 pt-1.5 border-t border-gray-100">
                          <span>Unit Price:</span>
                          <span className="text-gray-900">₹ {(standardMatch.list_price_inr || 0).toLocaleString('en-IN')}</span>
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
                      className={`mt-5 w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 ${
                        !isUsingAlternativeModel
                          ? "bg-slate-900 text-white ring-2 ring-slate-700 ring-offset-2"
                          : "bg-gray-800 hover:bg-gray-900 text-white"
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {!isUsingAlternativeModel ? "Selected: " : "Choose "} {standardMatch.model}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
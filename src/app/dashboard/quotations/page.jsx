"use client";

import { useEffect, useState, useRef } from "react";
import { RefreshCcw, Plus, X, Trash2, Edit, FileText, Search, ChevronRight, AlertCircle, ListPlus, DownloadCloud, UploadCloud, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import toast from "react-hot-toast";
import DataTable from "@/app/components/DataTable";
import ExcelImportPreviewModal from "@/app/components/quotations/ExcelImportPreviewModal";

const STATUS_STYLES = {
  draft: "bg-amber-100 text-amber-700 border border-amber-200",
  pending_approval: "bg-yellow-100 text-yellow-700 border border-yellow-200",
  approved: "bg-indigo-100 text-indigo-700 border border-indigo-200",
  sent: "bg-blue-100 text-blue-700 border border-blue-200",
  accepted: "bg-emerald-100 text-emerald-700 border border-emerald-200",
  declined: "bg-red-100 text-red-700 border border-red-200",
  expired: "bg-slate-100 text-slate-600 border border-slate-200",
  invoiced: "bg-purple-100 text-purple-700 border border-purple-200",
};

function InputField({ label, ...props }) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1.5">{label}</label>
      <input
        {...props}
        className="input-field w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 bg-slate-50 focus:bg-white"
      />
    </div>
  );
}

function TextAreaField({ label, ...props }) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1.5">{label}</label>
      <textarea
        {...props}
        className="input-field w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 bg-slate-50 focus:bg-white resize-none"
        rows={3}
      />
    </div>
  );
}

import { useSession } from "next-auth/react";
import { PERMISSIONS, hasPermission } from "@/lib/rbac/permissions";

function SearchableSelect({ options, value, onChange, onInputChange, placeholder, className, footerAction, displayValueOverride }) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedOption = options.find(o => o.value === value);
  const displayValue = isOpen ? query : (displayValueOverride !== undefined ? displayValueOverride : (selectedOption ? selectedOption.label : ""));

  const filtered = options.filter(o => (o.label || "").toLowerCase().includes((query || "").toLowerCase()));

  return (
    <div className="relative w-full" ref={wrapperRef}>
      <input
        type="text"
        className={className || "w-full border border-gray-300 rounded-md text-sm px-3 py-2 text-gray-700 bg-white focus:border-blue-500 outline-none"}
        placeholder={placeholder}
        value={displayValue}
        onChange={e => {
          setQuery(e.target.value);
          if (onInputChange) onInputChange(e.target.value);
          if (!isOpen) setIsOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            setIsOpen(false);
          }
        }}
        onClick={() => {
          if (!isOpen) {
            setQuery(displayValueOverride !== undefined ? displayValueOverride : (selectedOption ? selectedOption.label : ""));
            setIsOpen(true);
          }
        }}
      />
      {isOpen && (
        <div className="absolute z-[100] w-full max-h-[320px] mt-1 bg-white border border-gray-300 rounded-md shadow-lg overflow-auto divide-y divide-gray-100">
          {filtered.length > 0 ? filtered.map((o, idx) => (
            <div
              key={`${o.value}-${idx}`}
              className="px-3 py-2 text-sm cursor-pointer hover:bg-blue-50 text-gray-700 text-left flex items-center justify-between"
              onClick={() => {
                onChange(o.value);
                setQuery("");
                setIsOpen(false);
              }}
            >
              <div>
                <div className="font-medium text-gray-800">{o.label}</div>
                {o.isItem && (
                  <div className="text-xs text-gray-500 mt-0.5">Rate: ₹{parseFloat(o.rate || 0).toFixed(2)}</div>
                )}
              </div>
              {o.isItem && (
                <div className="text-right">
                  <div className="text-xs text-gray-500 font-normal">Available for Sale</div>
                  <div className="text-xs font-semibold text-gray-800 mt-0.5">{o.availableForSale} {o.unit}</div>
                </div>
              )}
            </div>
          )) : (
            <div className="px-3 py-2 text-sm text-gray-500 text-left">No results found</div>
          )}
          {footerAction && (
            <div
              className="px-3 py-2 text-sm font-semibold text-blue-600 cursor-pointer hover:bg-blue-50 border-t border-gray-100"
              onClick={() => {
                setIsOpen(false);
                footerAction.onClick();
              }}
            >
              {footerAction.label}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function QuotationsPage() {
  const { data: session } = useSession();
  const userPermissions = session?.user?.permissions || [];
  const canCreate = hasPermission(userPermissions, PERMISSIONS.QUOTATION.CREATE);
  const canEdit = hasPermission(userPermissions, PERMISSIONS.QUOTATION.EDIT);
  const canDelete = hasPermission(userPermissions, PERMISSIONS.QUOTATION.DELETE);

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingQuoteStatus, setEditingQuoteStatus] = useState(null);
  const [isCloning, setIsCloning] = useState(false);
  const [savingAction, setSavingAction] = useState(null); // 'draft' | 'submit' | null
  const saving = Boolean(savingAction);
  const [isSyncing, setIsSyncing] = useState(false);

  // Excel Bulk Import States
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [uploadingExcel, setUploadingExcel] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const fileInputRef = useRef(null);

  function showToast(message, type = "success") {
    if (type === "error") {
      toast.error(message);
    } else if (type === "info") {
      toast(message);
    } else {
      toast.success(message);
    }
  }

  const handleFullFetch = async () => {
    try {
      setIsSyncing(true);
      showToast("Fetching all quotations from Zoho Books...", "info");
      const res = await fetch("/api/sync/quotations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "full" })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to fetch from Zoho Books", "error");
      } else {
        showToast(`Synced ${data.processed || 0} quotations from Zoho Books!`, "success");
        await fetchQuotes();
      }
    } catch (e) {
      showToast("Error connecting to Zoho Books", "error");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRefresh = async () => {
    try {
      setIsSyncing(true);
      showToast("Syncing latest changes from Zoho Books...", "info");
      const res = await fetch("/api/sync/quotations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "incremental" })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to sync", "error");
      } else {
        showToast("Synchronized successfully!", "success");
        await fetchQuotes();
      }
    } catch (e) {
      showToast("Sync error", "error");
    } finally {
      setIsSyncing(false);
    }
  };

  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const page = Number(searchParams.get("page")) || 1;
  const limit = Number(searchParams.get("limit")) || 20;
  const search = searchParams.get("search") || "";
  const statusFilter = searchParams.get("status") || "all";
  const sortField = searchParams.get("sortField") || "estimate_number";
  const sortOrder = searchParams.get("sortOrder") || "desc";

  const [searchInput, setSearchInput] = useState(search);

  useEffect(() => {
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams);
      if (searchInput !== search) {
        if (searchInput) params.set("search", searchInput);
        else params.delete("search");
        params.set("page", "1");
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, pathname, router, searchParams, search]);

  const updateUrlParams = (updates) => {
    const params = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === "" || value === "all") params.delete(key);
      else params.set(key, value);
    });
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const handleSort = (field) => {
    if (sortField === field) {
      updateUrlParams({ sortOrder: sortOrder === "asc" ? "desc" : "asc", page: 1 });
    } else {
      updateUrlParams({ sortField: field, sortOrder: "desc", page: 1 });
    }
  };

  const { data: queryData, isLoading: loading, refetch: fetchQuotes } = useQuery({
    queryKey: ['quotations', page, limit, search, statusFilter, sortField, sortOrder],
    queryFn: async () => {
      const res = await fetch(`/api/zoho/quotes?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}&status=${statusFilter}&sortField=${sortField}&sortOrder=${sortOrder}`);
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    placeholderData: keepPreviousData
  });

  const { data: customersData } = useQuery({
    queryKey: ['customers-list'],
    queryFn: async () => {
      const res = await fetch(`/api/zoho/customers?limit=1000`);
      if (!res.ok) throw new Error("Failed to fetch customers");
      return res.json();
    },
    staleTime: 5 * 60 * 1000,
  });

  const { data: usersData } = useQuery({
    queryKey: ['users-list'],
    queryFn: async () => {
      const res = await fetch(`/api/users`);
      if (!res.ok) throw new Error("Failed to fetch users");
      return res.json();
    },
    staleTime: 5 * 60 * 1000,
  });

  const { data: itemsData } = useQuery({
    queryKey: ['items-list', 'active'],
    queryFn: async () => {
      const res = await fetch(`/api/zoho/items?excludeInactive=true`);
      if (!res.ok) throw new Error("Failed to fetch items");
      const json = await res.json();
      return json.data ? json.data : json;
    },
    staleTime: 5 * 60 * 1000,
  });

  const { data: taxesData } = useQuery({
    queryKey: ['taxes-list'],
    queryFn: async () => {
      const res = await fetch(`/api/zoho/taxes`);
      if (!res.ok) throw new Error("Failed to fetch taxes");
      const json = await res.json();
      return json.data ? json.data : json;
    },
    staleTime: 5 * 60 * 1000,
  });

  const quotes = queryData?.data || [];
  const customers = customersData?.data || [];
  const users = usersData || [];
  const items = (itemsData || []).filter((item) => {
    const status = String(item.status || item.rawZohoData?.status || "").toLowerCase();
    return status !== "inactive";
  });
  const taxes = taxesData || [];
  const pagination = queryData?.pagination || { total: 0, page: 1, limit: 20 };

  const initialFormState = {
    customer_id: "",
    customer_name: "",
    estimate_number: "",
    reference_number: "",
    subject: "",
    date: new Date().toISOString().split("T")[0],
    expiry_date: "",
    notes: "We thank you for your enquiry and look forward for your confirmation of order.",
    terms: "",
    discount_percent: 0,
    adjustment: 0,
    line_items: [{ item_id: "", name: "", description: "", quantity: 1, rate: 0, tax_id: "" }],
    cf_quotation_creater: "",
    salesperson: "",
    project_name: "",
    offer_status: "Open",
    estimated_margin: "",
    epc_customer: "",
    project: "",
    end_user: "",
    market_segment: "",
  };

  const [form, setForm] = useState(initialFormState);







  // Helper to get tax percentage from tax_id
  function getTaxPercentage(taxId) {
    if (!taxId) return 0;
    const tax = taxes.find(t => (t.zoho_tax_id || t.tax_id || t._id) === taxId);
    return tax ? tax.tax_percentage : 0;
  }

  useEffect(() => {

    // Check for pending items from Actuators conversion
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("new") === "true") {
      const pendingItems = localStorage.getItem("pending_quotation_items");
      const prefillCustomerId = urlParams.get("customerId");
      const selectionNumber = urlParams.get("selectionNumber");

      if (pendingItems) {
        try {
          const items = JSON.parse(pendingItems);
          setForm(prev => ({
            ...prev,
            line_items: items,
            customer_id: prefillCustomerId || prev.customer_id,
            reference_number: selectionNumber ? `Ref: ${selectionNumber}` : prev.reference_number
          }));
          if (canCreate) {
            setOpen(true);
          }
          localStorage.removeItem("pending_quotation_items");
          window.history.replaceState({}, '', '/dashboard/quotations');
        } catch (e) {
          console.error("Failed to load pending quotation items:", e);
        }
      } else if (prefillCustomerId) {
        setForm(prev => ({
          ...prev,
          customer_id: prefillCustomerId
        }));
        if (canCreate) {
          setOpen(true);
        }
        window.history.replaceState({}, '', '/dashboard/quotations');
      } else if (canCreate) {
        setOpen(true);
        window.history.replaceState({}, '', '/dashboard/quotations');
      }
    }

    const editId = urlParams.get("edit");
    if (editId) {
      openEditModal({ estimate_id: editId });
      window.history.replaceState({}, '', '/dashboard/quotations');
    }

    const cloneId = urlParams.get("clone");
    if (cloneId) {
      openEditModal({ estimate_id: cloneId }, true);
      window.history.replaceState({}, '', '/dashboard/quotations');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canCreate]);

  useEffect(() => {
    if (open && form.customer_id && !form.customer_name && customers.length > 0) {
      const cust = customers.find(c => (c.zoho_customer_id || c._id) === form.customer_id);
      if (cust) {
        setForm(prev => ({ ...prev, customer_name: cust.customer_name || cust.contact_name || "" }));
      }
    }
  }, [open, customers, form.customer_id, form.customer_name]);

  const formatDate = (date) => {
    if (!date) return "—";
    const dateStr = date.split("T")[0];
    const [y, m, d] = dateStr.split("-");
    return `${d}/${m}/${y}`;
  };

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(amount || 0);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleItemChange(index, field, value) {
    const updated = [...form.line_items];
    updated[index][field] = (field === "quantity" || field === "rate") ? Number(value) : value;
    setForm((prev) => ({ ...prev, line_items: updated }));
  }

  function addRow() {
    setForm((prev) => ({
      ...prev,
      line_items: [...prev.line_items, { item_id: "", name: "", description: "", quantity: 1, rate: 0, tax_id: prev.default_tax_id || "" }],
    }));
  }

  function removeRow(index) {
    setForm((prev) => ({
      ...prev,
      line_items: prev.line_items.filter((_, i) => i !== index),
    }));
  }

  // Excel Bulk Import Handlers
  async function handleDownloadTemplate() {
    try {
      setDownloadingTemplate(true);
      toast.loading("Generating Excel template with all Zoho Books items...", { id: "excel-template" });
      const res = await fetch("/api/quotations/excel/template");
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to download template");
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "QuoteFlow_Quotation_Items_Template.xlsx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Excel template downloaded!", { id: "excel-template" });
    } catch (err) {
      console.error("Template download error:", err);
      toast.error(err.message || "Failed to download template", { id: "excel-template" });
    } finally {
      setDownloadingTemplate(false);
    }
  }

  async function handleFileSelected(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input value so re-uploading the same file works
    e.target.value = "";

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      toast.error("Please upload an Excel (.xlsx) file.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    try {
      setUploadingExcel(true);
      toast.loading("Reading and validating Excel file...", { id: "excel-upload" });

      const res = await fetch("/api/quotations/excel/parse", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to parse Excel file");
      }

      toast.success(`Parsed ${data.summary.totalRows} items successfully!`, { id: "excel-upload" });
      setPreviewData(data);
      setIsPreviewOpen(true);
    } catch (err) {
      console.error("Excel parse error:", err);
      toast.error(err.message || "Failed to parse Excel file", { id: "excel-upload" });
    } finally {
      setUploadingExcel(false);
    }
  }

  function handleConfirmImport(validatedItems) {
    if (!validatedItems || validatedItems.length === 0) return;

    const newItems = validatedItems.map((item) => ({
      item_id: item.item_id || "",
      name: item.name || "",
      description: item.description || "",
      quantity: Number(item.quantity) || 1,
      rate: Number(item.rate) || 0,
      tax_id: item.tax_id || form.default_tax_id || "",
    }));

    setForm((prev) => {
      // If current line_items only has 1 blank row with 0 rate, replace it
      const isOnlyBlankRow =
        prev.line_items.length === 1 &&
        !prev.line_items[0].item_id &&
        !prev.line_items[0].name &&
        Number(prev.line_items[0].rate) === 0;

      const updatedLineItems = isOnlyBlankRow
        ? newItems
        : [...prev.line_items, ...newItems];

      return {
        ...prev,
        line_items: updatedLineItems,
      };
    });

    setIsPreviewOpen(false);
    setPreviewData(null);
    toast.success(`Imported ${newItems.length} items into quotation!`);
  }

  // Computed totals
  const subTotal = form.line_items.reduce((acc, item) => acc + item.quantity * item.rate, 0);
  const discountPercent = parseFloat(form.discount_percent) || 0;
  const discountAmount = (subTotal * discountPercent) / 100;
  const afterDiscount = subTotal - discountAmount;
  const taxTotal = form.line_items.reduce((acc, item) => {
    const lineAmount = item.quantity * item.rate;
    const taxPct = getTaxPercentage(item.tax_id);
    const lineTax = (lineAmount * taxPct) / 100;
    return acc + lineTax;
  }, 0);
  const adjustment = parseFloat(form.adjustment) || 0;
  const total = afterDiscount + taxTotal + adjustment;

  async function handleSaveQuotation(isSubmit = false) {
    if (!form.customer_id) {
      showToast("Please select a customer before saving the quotation.", "error");
      return;
    }

    const rawItems = form.line_items || [];
    if (rawItems.length === 0) {
      showToast("Quotation must contain at least one line item.", "error");
      return;
    }

    for (let i = 0; i < rawItems.length; i++) {
      const it = rawItems[i];
      const hasId = Boolean(it.item_id && String(it.item_id).trim());
      const hasName = Boolean(it.name && String(it.name).trim());
      const hasDesc = Boolean(it.description && String(it.description).trim());

      if (!hasId && !hasDesc && !hasName) {
        showToast(`Item #${i + 1}: Select an item or give a description to create the quotation.`, "error");
        return;
      }
    }

    // If updating an approved quotation, ask for explicit confirmation before submitting for approval
    if (editingId && isSubmit) {
      const isApproved = editingQuoteStatus === "approved" || editingQuoteStatus === "accepted";
      const confirmMessage = isApproved
        ? "Are you sure you want to update and submit this approved quotation for approval? Its status will change to 'Pending Approval' and it will require approver re-approval."
        : "Are you sure you want to submit this quotation for approval?";
      if (!window.confirm(confirmMessage)) {
        return;
      }
    }

    try {
      setSavingAction(isSubmit ? "submit" : "draft");
      const url = editingId ? `/api/zoho/quotes/${editingId}` : "/api/zoho/quotes/create";
      const method = editingId ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, isSubmit }),
      });
      const data = await res.json();
      if (!res.ok || data.success === false) {
        showToast(data.error || "Failed to save", "error");
        return;
      }

      if (editingId) {
        if (isSubmit) {
          showToast("Quotation updated and submitted for approval! Status is now Pending Approval.");
        } else {
          showToast("Quotation saved as Draft. Status changed to Draft.");
        }
      } else {
        showToast(isSubmit ? "Quotation submitted for approval!" : "Quotation saved as draft!");
      }

      setOpen(false);
      setEditingId(null);
      setEditingQuoteStatus(null);
      setIsCloning(false);
      setForm(initialFormState);
      fetchQuotes();
    } catch (err) {
      console.error(err);
      showToast("Something went wrong", "error");
    } finally {
      setSavingAction(null);
    }
  }

  async function deleteQuotation(id) {
    if (!window.confirm("Delete this quotation? This cannot be undone.")) return;
    try {
      const res = await fetch(`/api/zoho/quotes/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || data.success === false) { showToast(data.error || "Failed to delete", "error"); return; }
      showToast("Quotation deleted successfully");
      fetchQuotes();
    } catch { showToast("Something went wrong", "error"); }
  }

  async function openEditModal(quote, isClone = false) {
    const id = quote.zoho_estimate_id || quote.estimate_id || quote._id;
    const initialStatus = (quote.status || "").toLowerCase();

    if (!isClone && (initialStatus === "approved" || initialStatus === "accepted")) {
      showToast("Approved or accepted quotations cannot be edited.", "error");
      return;
    }

    setIsCloning(isClone);
    setEditingId(isClone ? null : id);
    setEditingQuoteStatus(isClone ? null : initialStatus);
    try {
      const res = await fetch(`/api/zoho/quotes/${id}`);
      const fullQuote = await res.json();

      if (!res.ok || fullQuote.error) {
        showToast(fullQuote.error || "Failed to fetch existing data from Zoho.", "error");
        setOpen(false);
        setEditingId(null);
        setEditingQuoteStatus(null);
        setIsCloning(false);
        return;
      }

      if (fullQuote) {
        const fetchedStatus = (fullQuote.status || initialStatus || "").toLowerCase();
        if (!isClone && (fetchedStatus === "approved" || fetchedStatus === "accepted")) {
          showToast("Approved or accepted quotations cannot be edited.", "error");
          setOpen(false);
          setEditingId(null);
          setEditingQuoteStatus(null);
          return;
        }

        setEditingQuoteStatus(isClone ? null : fetchedStatus);
        setForm({
          customer_id: fullQuote.customer_id || "",
          customer_name: fullQuote.customer_name || "",
          estimate_number: isClone ? "" : (fullQuote.estimate_number || ""),
          reference_number: isClone ? "" : (fullQuote.reference_number || ""),
          subject: fullQuote.subject || fullQuote.subject_content || "",
          date: isClone ? new Date().toISOString().split("T")[0] : (fullQuote.date || new Date().toISOString().split("T")[0]),
          expiry_date: fullQuote.expiry_date || "",
          notes: fullQuote.notes || "We thank you for your enquiry and look forward for your confirmation of order.",
          terms: fullQuote.terms || "",
          discount_percent: fullQuote.discount || 0,
          adjustment: fullQuote.adjustment || 0,
          line_items: fullQuote.line_items?.map((item) => ({
            ...(isClone ? {} : { line_item_id: item.line_item_id }),
            item_id: item.item_id,
            name: item.name || "",
            description: item.description || "",
            quantity: item.quantity || 1,
            rate: item.rate || 0,
            tax_id: item.tax_id || "",
          })) || [{ item_id: "", name: "", description: "", quantity: 1, rate: 0, tax_id: "" }],
          cf_quotation_creater: fullQuote.custom_fields?.find(cf => cf.api_name === "cf_quotation_creater")?.value || "",
          salesperson: fullQuote.salesperson_name || fullQuote.salesperson_id || "",
          project_name: fullQuote.project_id || fullQuote.custom_fields?.find(cf => cf.api_name === "cf_project_name" || cf.api_name === "project_name")?.value || "",
          offer_status: isClone ? "Open" : (fullQuote.custom_fields?.find(cf => cf.api_name === "cf_offer_status" || cf.api_name === "offer_status")?.value || "Open"),
          estimated_margin: fullQuote.custom_fields?.find(cf => cf.api_name === "cf_estimated_margin" || cf.api_name === "estimated_margin")?.value || "",
          epc_customer: fullQuote.custom_fields?.find(cf => cf.api_name === "cf_epc_customer" || cf.api_name === "epc_customer")?.value || "",
          project: fullQuote.custom_fields?.find(cf => cf.api_name === "cf_project" || cf.api_name === "project")?.value || "",
          end_user: fullQuote.custom_fields?.find(cf => cf.api_name === "cf_end_user" || cf.api_name === "end_user")?.value || "",
          market_segment: fullQuote.custom_fields?.find(cf => cf.api_name === "cf_market_segment" || cf.api_name === "market_segment")?.value || "",
        });
      }
    } catch (error) { console.error(error); }
    setOpen(true);
  }

  const filtered = quotes.filter(
    (q) => {
      const matchesSearch =
        q.estimate_number?.toLowerCase().includes(search.toLowerCase()) ||
        q.customer_name?.toLowerCase().includes(search.toLowerCase()) ||
        q.reference_number?.toLowerCase().includes(search.toLowerCase());

      const matchesStatus = statusFilter === "all" || q.status === statusFilter;

      return matchesSearch && matchesStatus;
    }
  );

  if (loading) {
    return (
      <div className="p-8">
        <div className="flex items-center gap-3 mb-8">
          <div className="shimmer h-8 w-48 rounded-lg" />
          <div className="shimmer h-8 w-24 rounded-lg ml-auto" />
        </div>
        <div className="shimmer h-12 w-full rounded-xl mb-4" />
        {[...Array(5)].map((_, i) => (
          <div key={i} className="shimmer h-14 w-full rounded-xl mb-2" />
        ))}
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto">

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quotations</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {quotes.length} quotation{quotes.length !== 1 ? "s" : ""} from Zoho
          </p>
        </div>
        <div className="flex gap-2">
          {canCreate && (
            <button
              onClick={() => { setEditingId(null); setEditingQuoteStatus(null); setForm(initialFormState); setOpen(true); }}
              className="btn-press flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium shadow-sm shadow-indigo-200 transition-colors"
            >
              <Plus size={16} />
              New Quotation
            </button>
          )}
          <button
            onClick={handleFullFetch}
            disabled={isSyncing}
            className="btn-press flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
            title="Fetch all quotations from Zoho Books"
          >
            <DownloadCloud size={16} className={isSyncing ? "animate-bounce" : ""} />
            {isSyncing ? "Syncing..." : "Full Fetch"}
          </button>
          <button
            onClick={handleRefresh}
            disabled={isSyncing}
            className="btn-press flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
          >
            <RefreshCcw size={16} className={isSyncing ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 mb-5">
        <select
          value={statusFilter}
          onChange={(e) => updateUrlParams({ status: e.target.value, page: 1 })}
          className="w-full sm:w-48 px-4 py-2.5 border border-slate-200 rounded-xl text-sm bg-white text-slate-800 outline-none focus:border-indigo-500"
        >
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="pending_approval">Pending Approval</option>
          <option value="approved">Approved</option>
          <option value="sent">Sent</option>
          <option value="accepted">Accepted</option>
          <option value="declined">Declined</option>
          <option value="expired">Expired</option>
        </select>
      </div>

      <div className="h-[600px]">
        <DataTable
          columns={[
            { label: "Date", sortKey: "date" },
            { label: "Quote No.", sortKey: "estimate_number" },
            { label: "Ref No.", sortKey: "reference_number" },
            { label: "Customer", sortKey: "customer_name" },
            { label: "Status", sortKey: "status" },
            { label: "Amount", sortKey: "total", className: "text-right" },
            { label: "Actions", className: "text-center" }
          ]}
          sortField={sortField}
          sortOrder={sortOrder}
          onSort={handleSort}
          data={quotes}
          loading={loading}
          page={page}
          limit={limit}
          total={pagination.total}
          onPageChange={(p) => updateUrlParams({ page: p })}
          onLimitChange={(l) => updateUrlParams({ limit: l, page: 1 })}
          onSearch={(v) => setSearchInput(v)}
          searchValue={searchInput}
          emptyStateText="No quotations found"
          emptyStateSubtext="Try adjusting your search or create a new quotation"
          renderRow={(q) => {
            const id = q.zoho_estimate_id || q.estimate_id || q._id;
            const rowStatus = (q.status || q.rawZohoData?.status || "draft").toLowerCase();
            return (
              <tr key={id} className="table-row-hover hover:bg-slate-50/70 group">
                <td className="px-5 py-4 text-slate-500 text-xs">{formatDate(q.date)}</td>
                <td className="px-5 py-4">
                  <Link
                    href={`/dashboard/quotations/${id}`}
                    className="flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800 group-hover:underline"
                  >
                    <FileText size={13} className="flex-shrink-0" />
                    {q.estimate_number}
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                  </Link>
                </td>
                <td className="px-5 py-4 text-slate-600">{q.reference_number || q.rawZohoData?.reference_number || "—"}</td>
                <td className="px-5 py-4">
                  <div className="font-medium text-slate-800">{q.customer_name}</div>
                </td>
                <td className="px-5 py-4">
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${STATUS_STYLES[rowStatus] || STATUS_STYLES.draft}`}>
                    {rowStatus.replace('_', ' ')}
                  </span>
                </td>
                <td className="px-5 py-4 text-right font-semibold text-slate-800">
                  {formatCurrency(q.total)}
                </td>
                <td className="px-5 py-4 text-center">
                  <div className="flex items-center justify-center gap-2">
                    {canEdit && rowStatus !== "approved" && rowStatus !== "accepted" && (
                      <button
                        onClick={() => openEditModal(q)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                        title="Edit"
                      >
                        <Edit size={15} />
                      </button>
                    )}
                    {(canCreate || canEdit) && (
                      <button
                        onClick={() => openEditModal(q, true)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-green-600 hover:bg-green-50 transition-colors"
                        title="Clone"
                      >
                        <svg className="w-[15px] h-[15px]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" /></svg>
                      </button>
                    )}
                    {canDelete && (
                      <button
                        onClick={() => deleteQuotation(id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        title="Delete"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          }}
        />
      </div>

      {open && (
        <div className="fixed top-0 bottom-0 right-0 left-0 md:left-64 bg-gray-50 flex justify-center items-start overflow-auto z-[50]">
          <div className="bg-white w-full min-h-full relative">
            <div className="flex justify-between items-center px-4 md:px-8 py-4 border-b border-gray-200 sticky top-0 bg-white z-10 shadow-sm">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-gray-600" />
                <h2 className="text-xl font-semibold text-gray-800 tracking-tight">
                  {editingId ? "Edit Estimate" : isCloning ? "Clone Estimate" : "New Estimate"}
                </h2>
              </div>
              <button
                onClick={() => {
                  setOpen(false);
                  setEditingId(null);
                  setEditingQuoteStatus(null);
                  setIsCloning(false);
                }}
                className="p-1.5 rounded-full text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            <div className="max-w-[1200px] mx-auto py-8 px-6 pb-40">
              {/* {editingId && (editingQuoteStatus === "approved" || editingQuoteStatus === "accepted") && (
                <div className="mb-8 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-3 shadow-sm">
                  <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
                  <div className="text-sm">
                    <div className="font-semibold text-amber-800">Notice: Editing an Approved Quotation</div>
                    <div className="mt-1 text-amber-700 leading-relaxed">
                      This quotation is currently <strong>Approved</strong>. Any changes will require re-approval:
                      <ul className="list-disc list-inside mt-1.5 space-y-1 text-xs text-amber-800">
                        <li><strong>Save as Draft:</strong> Saves all edits and changes status to <em>Draft</em>. The quotation cannot be treated as approved until re-submitted and approved.</li>
                        <li><strong>Update and Submit for Approval:</strong> Saves all edits and changes status to <em>Pending Approval</em>, notifying approvers for review.</li>
                      </ul>
                    </div>
                  </div>
                </div>
              )} */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-y-6 gap-x-8 mb-12">
                <div className="md:col-span-3 flex items-center md:justify-end">
                  <label className="text-sm font-medium text-red-500">Customer Name*</label>
                </div>
                <div className="md:col-span-6 flex items-center">
                  <SearchableSelect
                    options={customers.map((c) => {
                      const name = c.customer_name || c.contact_name || "";
                      return {
                        value: c.zoho_customer_id || c._id,
                        label: name + (c.company_name && c.company_name !== name ? ` (${c.company_name})` : "")
                      };
                    })}
                    value={form.customer_id}
                    onChange={(val) => {
                      const selected = customers.find((c) => (c.zoho_customer_id || c._id) === val);
                      const gstNo = (selected?.gst_no || selected?.rawZohoData?.gst_no || "").trim();
                      const gst18Tax = taxes.find(t => t.tax_name === "GST18" || (t.tax_name?.includes("GST") && !t.tax_name?.includes("IGST") && t.tax_percentage === 18));
                      const igst18Tax = taxes.find(t => t.tax_name === "IGST18" || (t.tax_name?.includes("IGST") && t.tax_percentage === 18));
                      const defaultTaxId = gstNo.startsWith("33") 
                        ? (gst18Tax ? (gst18Tax.zoho_tax_id || gst18Tax.tax_id || gst18Tax._id) : "")
                        : (igst18Tax ? (igst18Tax.zoho_tax_id || igst18Tax.tax_id || igst18Tax._id) : "");

                      setForm((prev) => ({
                        ...prev,
                        customer_id: val,
                        customer_name: selected?.customer_name || selected?.contact_name || "",
                        default_tax_id: defaultTaxId,
                        line_items: prev.line_items.map(item => ({
                          ...item,
                          tax_id: defaultTaxId
                        }))
                      }));
                    }}
                    placeholder="Select or add a customer"
                    className="w-full border border-gray-300 rounded-l-md text-sm px-3 py-2 text-gray-700 bg-white focus:border-blue-500 outline-none"
                  />
                  <button className="bg-blue-500 hover:bg-blue-600 p-2 rounded-r-md text-white transition-colors">
                    <Search size={18} />
                  </button>
                </div>
                <div className="md:col-span-3"></div>

                <div className="md:col-span-3 flex items-center md:justify-end">
                  <label className="text-sm font-medium text-red-500">Estimate#*</label>
                </div>
                <div className="md:col-span-6 flex gap-3">
                  <input type="text" value="Default Transaction Series" readOnly className="w-1/2 border border-gray-300 rounded-md text-sm px-3 py-2 bg-gray-50 text-gray-500 outline-none" />
                  <input type="text" value={form.estimate_number || ""} onChange={(e) => setForm({ ...form, estimate_number: e.target.value })} className="w-1/2 border border-gray-300 rounded-md text-sm px-3 py-2 outline-none focus:border-blue-500" placeholder="e.g. EST-0001" />
                </div>
                <div className="md:col-span-3"></div>

                <div className="md:col-span-3 flex items-center md:justify-end"><label className="text-sm font-medium text-gray-700">Reference#</label></div>
                <div className="md:col-span-6"><input type="text" name="reference_number" value={form.reference_number} onChange={handleChange} className="w-full border border-gray-300 rounded-md text-sm px-3 py-2 outline-none focus:border-blue-500" /></div>
                <div className="md:col-span-3"></div>

                <div className="md:col-span-3 flex items-center md:justify-end"><label className="text-sm font-medium text-gray-700">Creator</label></div>
                <div className="md:col-span-6">
                  <select name="cf_quotation_creater" value={form.cf_quotation_creater || ""} onChange={handleChange} className="w-full border border-gray-300 rounded-md text-sm px-3 py-2 outline-none focus:border-blue-500 bg-white">
                    <option value="">Select Creator</option>
                    {users.map(u => (
                      <option key={u._id} value={u._id}>{u.name}</option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-3"></div>

                <div className="md:col-span-3 flex items-center md:justify-end"><label className="text-sm font-medium text-red-500">Estimate Date*</label></div>
                <div className="md:col-span-6 flex gap-6 items-center">
                  <input type="date" name="date" value={form.date} onChange={handleChange} className="flex-1 border border-gray-300 rounded-md text-sm px-3 py-2 outline-none focus:border-blue-500" />
                  <label className="text-sm font-medium text-gray-700 whitespace-nowrap">Expiry Date</label>
                  <input type="date" name="expiry_date" value={form.expiry_date} onChange={handleChange} className="flex-1 border border-gray-300 rounded-md text-sm px-3 py-2 outline-none focus:border-blue-500" />
                </div>
                <div className="md:col-span-3"></div>

                <div className="md:col-span-12 border-t border-gray-100 my-4"></div>

                <div className="md:col-span-3 flex items-center md:justify-end"><label className="text-sm font-medium text-red-500">Salesperson*</label></div>
                <div className="md:col-span-6">
                  <select name="salesperson" value={form.salesperson || ""} onChange={handleChange} className="w-full border border-gray-300 rounded-md text-sm px-3 py-2 outline-none focus:border-blue-500 bg-white">
                    <option value="">Select or Add Salesperson</option>
                    <option value="Mr.Krishnarajan">Mr.Krishnarajan</option>
                    {/* {users.map(u => (
                      <option key={u._id} value={u._id}>{u.name}</option>
                    ))} */}
                  </select>
                </div>
                <div className="md:col-span-3"></div>

                <div className="md:col-span-3 flex items-center md:justify-end"><label className="text-sm font-medium text-gray-700">Project Name</label></div>
                <div className="md:col-span-6">
                  <select name="project_name" value={form.project_name || ""} onChange={handleChange} className="w-full border border-gray-300 rounded-md text-sm px-3 py-2 outline-none focus:border-blue-500 bg-white">
                    <option value="">Select a project</option>
                  </select>
                  <p className="text-xs text-gray-500 mt-1">Select a customer to associate a project.</p>
                </div>
                <div className="md:col-span-3"></div>

                <div className="md:col-span-3 flex items-center md:justify-end"><label className="text-sm font-medium text-red-500">Offer Status *</label></div>
                <div className="md:col-span-3">
                  <select name="offer_status" value={form.offer_status || "Open"} onChange={handleChange} className="w-full border border-gray-300 rounded-md text-sm px-3 py-2 outline-none focus:border-blue-500 bg-white">
                    <option value="Open">Open</option>
                    <option value="Closed">Closed</option>
                    <option value="In Progress">In Progress</option>
                  </select>
                </div>
                <div className="md:col-span-2 flex items-center md:justify-end"><label className="text-sm font-medium text-red-500">Estimated Margin *</label></div>
                <div className="md:col-span-4">
                  <input type="text" name="estimated_margin" value={form.estimated_margin || ""} onChange={handleChange} className="w-full border border-gray-300 rounded-md text-sm px-3 py-2 outline-none focus:border-blue-500" />
                </div>

                <div className="md:col-span-3 flex items-center md:justify-end"><label className="text-sm font-medium text-gray-700">EPC/ Customer</label></div>
                <div className="md:col-span-3">
                  <input type="text" name="epc_customer" value={form.epc_customer || ""} onChange={handleChange} className="w-full border border-gray-300 rounded-md text-sm px-3 py-2 outline-none focus:border-blue-500" />
                </div>
                <div className="md:col-span-2 flex items-center md:justify-end"><label className="text-sm font-medium text-gray-700">Project</label></div>
                <div className="md:col-span-4">
                  <input type="text" name="project" value={form.project || ""} onChange={handleChange} className="w-full border border-gray-300 rounded-md text-sm px-3 py-2 outline-none focus:border-blue-500" />
                </div>

                <div className="md:col-span-3 flex items-center md:justify-end"><label className="text-sm font-medium text-gray-700">End User</label></div>
                <div className="md:col-span-3">
                  <input type="text" name="end_user" value={form.end_user || ""} onChange={handleChange} className="w-full border border-gray-300 rounded-md text-sm px-3 py-2 outline-none focus:border-blue-500" />
                </div>
                <div className="md:col-span-2 flex items-center md:justify-end"><label className="text-sm font-medium text-red-500">Market Segment *</label></div>
                <div className="md:col-span-4">
                  <select name="market_segment" value={form.market_segment || ""} onChange={handleChange} className="w-full border border-gray-300 rounded-md text-sm px-3 py-2 outline-none focus:border-blue-500 bg-white">
                    <option value="">Select Market Segment</option>
                    <option value="Oil & Gas">Oil & Gas</option>
                    <option value="Marine & Offshore">Marine & Offshore</option>
                    <option value="Water & Waste Water Treatment">Water & Waste Water Treatment</option>
                    <option value="General Industry">General Industry</option>
                    <option value="HVAC">HVAC</option>
                    <option value="Chemical & Petrochemical">Chemical & Petrochemical</option>
                    <option value="Pharmaceutical">Pharmaceutical</option>
                    <option value="Mining and Cement / Steel">Mining and Cement / Steel</option>
                    <option value="Energy">Energy</option>
                    <option value="Fire Fighting">Fire Fighting</option>
                    <option value="Food & Pharma">Food & Pharma</option>
                    <option value="Paper / Pulp / Sugar">Paper / Pulp / Sugar</option>
                    <option value="Building Solutions">Building Solutions</option>
                    <option value="Textile">Textile</option>
                  </select>
                </div>

                <div className="md:col-span-12 border-t border-gray-100 my-4"></div>

                <div className="md:col-span-3 flex items-center md:justify-end"><label className="text-sm font-medium text-gray-700">Subject</label></div>
                <div className="md:col-span-6"><input type="text" name="subject" value={form.subject} onChange={handleChange} placeholder="Let your customer know what this Estimate is for" className="w-full border border-gray-300 rounded-md text-sm px-3 py-2 outline-none focus:border-blue-500" /></div>
                <div className="md:col-span-3"></div>
              </div>

              {/* Quotation Items Header & Excel Bulk Actions */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                <div>
                  <h3 className="text-base font-semibold text-gray-800 flex items-center gap-2">
                    Quotation Items
                    <span className="text-xs font-normal text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                      {form.line_items.length} {form.line_items.length === 1 ? "item" : "items"}
                    </span>
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Add items manually below or use Excel to import in bulk
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    disabled={downloadingTemplate}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 hover:text-blue-600 transition-colors shadow-xs disabled:opacity-60 cursor-pointer"
                    title="Download Excel template containing all Zoho Books items"
                  >
                    <DownloadCloud size={14} className={downloadingTemplate ? "animate-bounce text-blue-600" : "text-gray-500"} />
                    {downloadingTemplate ? "Generating..." : "Download Excel Template"}
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingExcel}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 active:scale-[0.98] transition-all shadow-xs disabled:opacity-60 cursor-pointer"
                    title="Upload completed Excel template to import multiple items"
                  >
                    <UploadCloud size={14} className={uploadingExcel ? "animate-spin" : ""} />
                    {uploadingExcel ? "Reading Excel..." : "Import Excel File"}
                  </button>

                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileSelected}
                    accept=".xlsx, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    className="hidden"
                  />
                </div>
              </div>

              <div className="mb-6 bg-white border border-gray-200 rounded-lg shadow-sm overflow-visible">
                <table className="w-full text-left">
                  <thead className="bg-gray-50 border-b border-gray-200 text-xs text-gray-500 uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3.5 font-medium w-14 text-center rounded-tl-lg">S.No</th>
                      <th className="px-5 py-3.5 font-medium">Item Details</th>
                      <th className="px-5 py-3.5 font-medium w-32 text-right">Quantity</th>
                      <th className="px-5 py-3.5 font-medium w-40 text-right">Rate</th>
                      <th className="px-5 py-3.5 font-medium w-40 text-right">Tax</th>
                      <th className="px-5 py-3.5 font-medium w-32 text-right">Amount</th>
                      <th className="px-3 py-3.5 w-12 rounded-tr-lg"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {form.line_items.map((item, index) => {
                      const lineAmount = item.quantity * item.rate;
                      const lineTaxPct = getTaxPercentage(item.tax_id);
                      const lineTax = (lineAmount * lineTaxPct) / 100;
                      return (
                        <tr key={index} className="hover:bg-gray-50 transition-colors group">
                          <td className="px-4 py-3 align-top text-center text-sm font-medium text-gray-500 pt-4">
                            {index + 1}
                          </td>
                          <td className="px-5 py-3 align-top">
                            <SearchableSelect
                              options={items.map(zohoItem => {
                                const rawData = zohoItem.rawZohoData || zohoItem;
                                const availableForSale = rawData.available_for_sale ?? zohoItem.available_stock ?? 0;
                                return {
                                  value: zohoItem.zoho_item_id || zohoItem.item_id || zohoItem._id,
                                  label: zohoItem.name,
                                  rate: zohoItem.rate || zohoItem.purchase_rate || 0,
                                  availableForSale: availableForSale,
                                  unit: zohoItem.unit || rawData.unit || "pcs",
                                  isItem: true
                                };
                              })}
                              value={item.item_id || ""}
                              displayValueOverride={item.name}
                              onInputChange={(val) => {
                                handleItemChange(index, "name", val);
                                if (item.item_id) {
                                  handleItemChange(index, "item_id", "");
                                }
                              }}
                              onChange={(val) => {
                                const selectedItem = items.find(i => (i.zoho_item_id || i.item_id || i._id) === val);
                                const updated = [...form.line_items];
                                if (selectedItem) {
                                  updated[index] = {
                                    ...updated[index],
                                    item_id: val,
                                    name: selectedItem.name,
                                    description: selectedItem.description || selectedItem.purchase_description || "",
                                    rate: selectedItem.rate || selectedItem.purchase_rate || 0,
                                    tax_id: form.default_tax_id || updated[index].tax_id || ""
                                  };
                                } else {
                                  updated[index] = { ...updated[index], item_id: "", name: "", description: "", rate: 0 };
                                }
                                setForm(prev => ({ ...prev, line_items: updated }));
                              }}
                              placeholder="Select or type an item name..."
                              className="w-full bg-white border border-gray-200 rounded px-2 py-1.5 text-sm outline-none text-gray-800 font-medium focus:border-blue-500 mb-1"
                              footerAction={{
                                label: "Add new item +",
                                onClick: () => window.open('/dashboard/items/new', '_blank')
                              }}
                            />
                            <textarea
                              value={item.description || ""}
                              onChange={e => handleItemChange(index, "description", e.target.value)}
                              placeholder="Item description..."
                              className="w-full text-xs text-gray-500 bg-transparent border-0 focus:ring-0 outline-none resize-y-none mt-1"
                              rows={4}
                            />
                          </td>
                          <td className="px-5 py-3 align-top">
                            <input type="number" min="1" value={item.quantity} onChange={e => handleItemChange(index, "quantity", e.target.value)} className="w-full text-right bg-transparent border border-gray-200 rounded px-2 py-1 outline-none text-sm focus:border-blue-500" />
                          </td>
                          <td className="px-5 py-3 align-top">
                            <input type="number" min="0" step="any" value={item.rate} onChange={e => handleItemChange(index, "rate", e.target.value)} className="w-full text-right bg-transparent border border-gray-200 rounded px-2 py-1 outline-none text-sm focus:border-blue-500" />
                          </td>
                          <td className="px-5 py-3 align-top">
                            <select
                              value={item.tax_id || ""}
                              onChange={e => handleItemChange(index, "tax_id", e.target.value)}
                              className="w-full bg-transparent border border-gray-200 rounded px-2 py-1 outline-none text-sm text-gray-700 focus:border-blue-500"
                            >
                              <option value="">No Tax</option>
                              {taxes.map(t => {
                                const tid = t.zoho_tax_id || t.tax_id || t._id;
                                return (
                                  <option key={tid} value={tid}>{t.tax_name} ({t.tax_percentage}%)</option>
                                );
                              })}
                            </select>
                            {lineTax > 0 && <div className="text-xs text-green-600 mt-1 text-right">+{formatCurrency(lineTax)}</div>}
                          </td>
                          <td className="px-5 py-3 align-top text-right text-sm text-gray-800 font-semibold pt-4">
                            {formatCurrency(lineAmount)}
                          </td>
                          <td className="px-3 py-3 align-top text-center pt-4">
                            <button onClick={() => removeRow(index)} className="text-gray-400 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100">
                              <X size={18} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="bg-gray-50 px-5 py-3 border-t border-gray-200 flex items-center justify-between">
                  <button type="button" onClick={addRow} className="text-blue-600 hover:text-blue-800 hover:underline text-sm flex items-center font-medium transition-colors">
                    <Plus size={15} className="mr-1" /> Add New Row
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs text-gray-500 hover:text-blue-600 flex items-center gap-1.5 font-medium transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet size={13} className="text-gray-400" />
                    Or import items from Excel
                  </button>
                </div>
              </div>

              <div className="flex flex-col md:flex-row justify-between mt-8">
                <div className="w-full md:w-1/2 pr-8 space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Customer Notes</label>
                    <textarea value={form.notes} onChange={handleChange} name="notes" rows={4} className="w-full border border-gray-300 rounded-md p-3 text-sm outline-none focus:border-blue-500 text-gray-700 shadow-sm" placeholder="We thank you for your enquiry and look forward for your confirmation of order."></textarea>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Terms & Conditions</label>
                    <textarea value={form.terms} onChange={handleChange} name="terms" rows={5} className="w-full border border-gray-300 rounded-md p-3 text-sm outline-none focus:border-blue-500 text-gray-700 shadow-sm" placeholder="All our transactions are governed by TruFlow Solutions Pvt Ltd's General Terms and Conditions for Sale..."></textarea>
                  </div>
                </div>

                <div className="w-full md:w-[400px] bg-gray-50 p-6 rounded-lg border border-gray-200 shadow-sm h-fit">
                  <div className="flex justify-between items-center mb-5 text-sm">
                    <span className="font-semibold text-gray-700">Sub Total</span>
                    <span className="font-semibold text-gray-900">{formatCurrency(subTotal)}</span>
                  </div>
                  <div className="flex justify-between items-center mb-5 text-sm">
                    <span className="text-gray-600">Discount</span>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center border border-gray-300 rounded overflow-hidden bg-white">
                        <input type="number" min="0" max="100" step="any" value={form.discount_percent} onChange={e => setForm(prev => ({ ...prev, discount_percent: e.target.value }))} className="w-14 text-right px-2 py-1.5 text-sm outline-none" placeholder="0" />
                        <span className="bg-gray-100 text-gray-500 px-2 py-1.5 border-l border-gray-300 font-medium">%</span>
                      </div>
                      <span className="text-red-500 font-medium w-20 text-right">-{formatCurrency(discountAmount)}</span>
                    </div>
                  </div>
                  {taxTotal > 0 && (
                    <div className="flex justify-between items-center mb-5 text-sm">
                      <span className="text-gray-600">Tax</span>
                      <span className="text-green-600 font-medium">+{formatCurrency(taxTotal)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center mb-5 text-sm">
                    <span className="text-gray-600">Adjustment</span>
                    <div className="flex items-center gap-3">
                      <input type="number" step="any" value={form.adjustment} onChange={e => setForm(prev => ({ ...prev, adjustment: e.target.value }))} className="w-24 border border-gray-300 rounded text-right px-3 py-1.5 text-sm outline-none bg-white" placeholder="0.00" />
                      <span className="text-gray-900 font-medium w-20 text-right">{formatCurrency(adjustment)}</span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center pt-5 border-t border-gray-200 mt-2">
                    <span className="text-base font-bold text-gray-900">Total ( ₹ )</span>
                    <span className="text-xl font-bold text-gray-900">{formatCurrency(total)}</span>
                  </div>
                </div>
              </div>

            </div>

            <div className="fixed bottom-0 left-0 md:left-64 right-0 bg-white border-t border-gray-200 px-4 md:px-8 py-4 flex justify-between items-center z-[60] shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleSaveQuotation(false)}
                  disabled={saving}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-md text-sm font-medium transition-colors shadow-sm disabled:opacity-50"
                >
                  {savingAction === "draft" ? "Saving Draft..." : "Save as Draft"}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveQuotation(true)}
                  disabled={saving}
                  className="bg-gray-100 border border-gray-300 text-gray-800 hover:bg-gray-200 px-5 py-2 rounded-md text-sm font-medium transition-colors disabled:opacity-50"
                >
                  {savingAction === "submit"
                    ? "Submitting..."
                    : editingId
                    ? "Update and Submit for Approval"
                    : "Save and Submit for Approval"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setEditingId(null);
                    setEditingQuoteStatus(null);
                    setIsCloning(false);
                  }}
                  disabled={saving}
                  className="bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 px-5 py-2 rounded-md text-sm font-medium transition-colors"
                >
                  Cancel
                </button>
              </div>
              <div className="text-sm text-gray-500 flex items-center gap-2">
                PDF Template: <span className="font-medium text-gray-800">Truflow Final</span> <a href="#" className="text-blue-600 hover:underline">Change</a>
              </div>
            </div>
            {/* Excel Bulk Import Preview Modal */}
            <ExcelImportPreviewModal
              isOpen={isPreviewOpen}
              onClose={() => {
                setIsPreviewOpen(false);
                setPreviewData(null);
              }}
              data={previewData}
              currencyCode="INR"
              onConfirmImport={handleConfirmImport}
              onReupload={() => {
                setIsPreviewOpen(false);
                setTimeout(() => fileInputRef.current?.click(), 150);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
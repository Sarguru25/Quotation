"use client";

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import PneumaticActuators from '../components/pneumatic_actuators';
import ElectricActuator from '../components/electric_actuator';
import Accessories from '../components/accessories';
import SelectionProductsTable from '../components/SelectionProductsTable';
import toast from 'react-hot-toast';

function SelectionNewContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get('edit') || searchParams.get('id');

  const [activeTab, setActiveTab] = useState('pneumatic');
  const [products, setProducts] = useState([]);
  const [editProduct, setEditProduct] = useState(null);
  const [savingAction, setSavingAction] = useState(null); // 'draft' | 'submit' | null
  const [isLoadingExisting, setIsLoadingExisting] = useState(Boolean(editId));
  const [existingSelectionNumber, setExistingSelectionNumber] = useState('');
  const [masterDiscounts, setMasterDiscounts] = useState({
    pneumatic: 0,
    electric: 0,
    accessories: 0,
  });

  // Fetch existing selection if editing
  useEffect(() => {
    if (!editId) return;

    async function loadSelection() {
      try {
        setIsLoadingExisting(true);
        const res = await fetch(`/api/selections/${editId}`);
        if (!res.ok) {
          toast.error('Failed to load selection');
          return;
        }
        const data = await res.json();
        setExistingSelectionNumber(data.selection_number || '');
        setProducts(data.products || []);
      } catch (err) {
        console.error('Error loading selection:', err);
        toast.error('Failed to load selection');
      } finally {
        setIsLoadingExisting(false);
      }
    }

    loadSelection();
  }, [editId]);

  const handleSaveProduct = (product) => {
    if (editProduct) {
      setProducts(prev => prev.map(p => (p.id === product.id ? product : p)));
      setEditProduct(null);
      toast.success('Product updated in selection');
    } else {
      setProducts(prev => [...prev, product]);
      toast.success('Product added to selection');
    }
  };

  const handleEdit = (prod) => {
    setEditProduct(prod);
    if (prod.productCategory === 'Pneumatic Actuator') setActiveTab('pneumatic');
    else if (prod.productCategory === 'Electric Actuator') setActiveTab('electric');
    else if (prod.productCategory === 'Accessories') setActiveTab('accessories');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRemove = (id) => {
    setProducts(prev => prev.filter(p => p.id !== id));
    if (editProduct?.id === id) setEditProduct(null);
    toast.success('Product removed');
  };

  const handleSaveSelection = async (isSubmit = false) => {
    if (products.length === 0) {
      toast.error('Please add at least one product to the selection');
      return;
    }

    const action = isSubmit ? 'submit' : 'draft';
    setSavingAction(action);

    try {
      const payload = {
        products: products,
        isSubmit: isSubmit,
        status: isSubmit ? 'Submit for approvel' : 'Draft',
      };

      const url = editId ? `/api/selections/${editId}` : '/api/selections';
      const method = editId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        toast.error(data.error || 'Failed to save selection');
        return;
      }

      toast.success(data.message || (isSubmit ? 'Submitted for approval!' : 'Saved as draft!'));
      router.push('/dashboard/selection');
    } catch (err) {
      console.error('Error saving selection:', err);
      toast.error('An error occurred while saving the selection');
    } finally {
      setSavingAction(null);
    }
  };

  if (isLoadingExisting) {
    return (
      <div className="flex justify-center items-center h-96">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 bg-gray-50/50 min-h-screen font-sans space-y-6">
      {/* Top Header, Tabs & Master Discount (Aligned with 12-col grid below) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-end">
        {/* Left: Title + Segmented Tabs (matches Product Details width) */}
        <div className="xl:col-span-7 space-y-5">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/selection"
              className="p-2 text-gray-400 hover:text-gray-700 hover:bg-white rounded-xl border border-gray-200 transition-colors shadow-sm shrink-0"
              title="Back to Selections"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-gray-800 leading-tight">
                  {editId ? `Edit Selection ${existingSelectionNumber}` : 'New Selection'}
                </h1>
                {existingSelectionNumber && (
                  <span className="bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full text-xs font-semibold">
                    {existingSelectionNumber}
                  </span>
                )}
              </div>
              <p className="text-gray-500 text-sm mt-0.5">
                Calculate models, configure pricing &amp; submit for approval
              </p>
            </div>
          </div>

          {/* SEGMENTED CONTROL / TABS */}
          <div className="w-full overflow-x-auto">
            <div className="inline-flex bg-gray-200/60 p-1.5 rounded-2xl gap-1.5 min-w-max">
              <button
                type="button"
                onClick={() => { setActiveTab('pneumatic'); setEditProduct(null); }}
                className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  activeTab === 'pneumatic'
                    ? 'bg-white text-gray-800 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/80'
                }`}
              >
                Pneumatic Actuators
              </button>
              <button
                type="button"
                onClick={() => { setActiveTab('electric'); setEditProduct(null); }}
                className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  activeTab === 'electric'
                    ? 'bg-white text-gray-800 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/80'
                }`}
              >
                Electric Actuators
              </button>
              <button
                type="button"
                onClick={() => { setActiveTab('accessories'); setEditProduct(null); }}
                className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  activeTab === 'accessories'
                    ? 'bg-white text-gray-800 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/80'
                }`}
              >
                Accessories
              </button>
            </div>
          </div>
        </div>

        {/* Right: Master Discount Card (matches Selection Output width) */}
        <div className="xl:col-span-5 bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-gray-800 uppercase tracking-wider">
              Master Discount
            </span>
            <span className="text-[11px] text-gray-400 font-medium">
              Default for all items
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1.5 truncate">
                Pneumatic
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={masterDiscounts.pneumatic}
                  onChange={(e) =>
                    setMasterDiscounts(prev => ({
                      ...prev,
                      pneumatic: e.target.value === '' ? '' : parseFloat(e.target.value) || 0,
                    }))
                  }
                  placeholder="0"
                  className="w-full bg-gray-50 border border-gray-200 text-gray-800 py-2 pl-3 pr-7 rounded-xl text-sm font-semibold focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-all"
                />
                <span className="absolute right-2.5 top-2 text-xs font-semibold text-gray-400 pointer-events-none">%</span>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1.5 truncate">
                Electric
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={masterDiscounts.electric}
                  onChange={(e) =>
                    setMasterDiscounts(prev => ({
                      ...prev,
                      electric: e.target.value === '' ? '' : parseFloat(e.target.value) || 0,
                    }))
                  }
                  placeholder="0"
                  className="w-full bg-gray-50 border border-gray-200 text-gray-800 py-2 pl-3 pr-7 rounded-xl text-sm font-semibold focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-all"
                />
                <span className="absolute right-2.5 top-2 text-xs font-semibold text-gray-400 pointer-events-none">%</span>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1.5 truncate">
                Accessories
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={masterDiscounts.accessories}
                  onChange={(e) =>
                    setMasterDiscounts(prev => ({
                      ...prev,
                      accessories: e.target.value === '' ? '' : parseFloat(e.target.value) || 0,
                    }))
                  }
                  placeholder="0"
                  className="w-full bg-gray-50 border border-gray-200 text-gray-800 py-2 pl-3 pr-7 rounded-xl text-sm font-semibold focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-all"
                />
                <span className="absolute right-2.5 top-2 text-xs font-semibold text-gray-400 pointer-events-none">%</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* DYNAMIC CALCULATION COMPONENT */}
      <div>
        {activeTab === 'pneumatic' && (
          <PneumaticActuators
            onSave={handleSaveProduct}
            editProduct={editProduct}
            onCancel={() => setEditProduct(null)}
            defaultDiscount={parseFloat(masterDiscounts.pneumatic) || 0}
            defaultAccessoriesDiscount={parseFloat(masterDiscounts.accessories) || 0}
          />
        )}

        {activeTab === 'electric' && (
          <ElectricActuator
            onSave={handleSaveProduct}
            editProduct={editProduct}
            onCancel={() => setEditProduct(null)}
            defaultDiscount={parseFloat(masterDiscounts.electric) || 0}
          />
        )}

        {activeTab === 'accessories' && (
          <Accessories
            onSave={handleSaveProduct}
            editProduct={editProduct}
            onCancel={() => setEditProduct(null)}
            defaultDiscount={parseFloat(masterDiscounts.accessories) || 0}
          />
        )}
      </div>

      {/* SELECTION PRODUCTS TABLE WITH DRAFT & SUBMIT ACTIONS */}
      <SelectionProductsTable
        products={products}
        onEdit={handleEdit}
        onRemove={handleRemove}
        onSaveDraft={() => handleSaveSelection(false)}
        onSubmitForApproval={() => handleSaveSelection(true)}
        savingAction={savingAction}
        editProductId={editProduct?.id}
      />
    </div>
  );
}

export default function SelectionNewPage() {
  return (
    <Suspense fallback={
      <div className="flex justify-center items-center h-96">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    }>
      <SelectionNewContent />
    </Suspense>
  );
}

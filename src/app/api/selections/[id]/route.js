import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import dbConnect from "@/lib/db";
import Selection from "@/models/Selection";
import { PERMISSIONS, hasPermission } from "@/lib/rbac/permissions";

export async function GET(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    await dbConnect();

    const selection = await Selection.findById(id)
      .populate("created_by", "name email")
      .populate("approved_by", "name email")
      .populate("submitted_by", "name email")
      .populate("rejected_by", "name email")
      .lean();

    if (!selection) {
      return NextResponse.json({ error: "Selection not found" }, { status: 404 });
    }

    return NextResponse.json(selection);
  } catch (error) {
    console.error("GET /api/selections/[id] Error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

export async function PUT(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userPermissions = session.user.permissions || [];
    const { id } = await params;
    await dbConnect();

    const existingSelection = await Selection.findById(id);
    if (!existingSelection) {
      return NextResponse.json({ error: "Selection not found" }, { status: 404 });
    }

    // Only allow editing if draft, or if admin/manager
    const canEdit = hasPermission(userPermissions, PERMISSIONS.SELECTION.EDIT) ||
                    hasPermission(userPermissions, PERMISSIONS.CUSTOM_QUOTE.EDIT) ||
                    session.user.role === "Admin";
    if (!canEdit) {
      return NextResponse.json({ error: "Forbidden: No edit permission" }, { status: 403 });
    }

    if (existingSelection.status === "Approved" && session.user.role !== "Admin") {
      return NextResponse.json({ error: "Cannot edit an approved selection" }, { status: 400 });
    }

    const body = await req.json();
    const {
      products = existingSelection.products,
      status,
      isSubmit = false,
    } = body;

    // Recalculate totals
    let sub_total = 0;
    let discount_total = 0;
    let total_amount = 0;

    const processedProducts = products.map((prod, index) => {
      const qty = Number(prod.quantity) || 1;
      const unitPrice = Number(prod.unitPriceTotal) || 0;
      const discountPct = Number(prod.discount) || 0;
      const discountAmt = Number(prod.discountAmount) || 0;
      const discountedUnit = Number(prod.discountedUnitPrice) || (unitPrice - discountAmt);
      const lineTotal = Number(prod.amountInINR) || (discountedUnit * qty);

      sub_total += unitPrice * qty;
      discount_total += discountAmt * qty;
      total_amount += lineTotal;

      return {
        ...prod,
        id: prod.id || `${Date.now()}_${index}`,
        quantity: qty,
        unitPriceTotal: unitPrice,
        discount: discountPct,
        discountAmount: discountAmt,
        discountedUnitPrice: discountedUnit,
        amountInINR: lineTotal,
      };
    });

    const updateData = {
      products: processedProducts,
      items_count: processedProducts.length,
      sub_total,
      discount_total,
      total_amount,
    };

    if (isSubmit || status === "Submit for approvel") {
      updateData.status = "Submit for approvel";
      updateData.submitted_at = new Date();
      updateData.submitted_by = session.user.id;
    } else if (status) {
      updateData.status = status;
    }

    const updated = await Selection.findByIdAndUpdate(id, updateData, { new: true, runValidators: true });

    return NextResponse.json({
      success: true,
      data: updated,
      message: updateData.status === "Submit for approvel"
        ? `Selection ${updated.selection_number} submitted for approval!`
        : `Selection ${updated.selection_number} updated successfully!`
    });
  } catch (error) {
    console.error("PUT /api/selections/[id] Error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userPermissions = session.user.permissions || [];
    const { id } = await params;
    await dbConnect();

    const selection = await Selection.findById(id);
    if (!selection) {
      return NextResponse.json({ error: "Selection not found" }, { status: 404 });
    }

    const isCreator = selection.created_by?.toString() === session.user.id;
    const canDelete = hasPermission(userPermissions, PERMISSIONS.SELECTION.DELETE) ||
                      hasPermission(userPermissions, PERMISSIONS.CUSTOM_QUOTE.DELETE) ||
                      session.user.role === "Admin" ||
                      (isCreator && selection.status === "Draft");

    if (!canDelete) {
      return NextResponse.json({ error: "Forbidden: No delete permission" }, { status: 403 });
    }

    await Selection.findByIdAndDelete(id);

    return NextResponse.json({ success: true, message: "Selection deleted successfully" });
  } catch (error) {
    console.error("DELETE /api/selections/[id] Error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}


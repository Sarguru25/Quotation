import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import dbConnect from "@/lib/db";
import Selection from "@/models/Selection";

export async function POST(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    await dbConnect();

    const selection = await Selection.findById(id);
    if (!selection) {
      return NextResponse.json({ error: "Selection not found" }, { status: 404 });
    }

    if (selection.status !== "Approved") {
      return NextResponse.json({ error: "Only approved selections can be converted to quotation" }, { status: 400 });
    }

    if (!selection.products || selection.products.length === 0) {
      return NextResponse.json({ error: "Selection has no products to convert" }, { status: 400 });
    }

    // Format products into quotation line items
    const quotationItems = selection.products.map((prod) => ({
      item_id: "",
      name: prod.productCategory || "Actuator",
      description: prod.description || prod.detailsSummary || "",
      quantity: Number(prod.quantity) || 1,
      rate: Number(prod.discountedUnitPrice) || Number(prod.unitPriceTotal) || 0,
      tax_id: "",
      tax_percentage: 0
    }));

    // Mark as converted
    selection.converted_to_quotation = true;
    selection.converted_at = new Date();
    await selection.save();

    return NextResponse.json({
      success: true,
      message: `Selection ${selection.selection_number} converted for quotation`,
      quotationItems,
      selectionNumber: selection.selection_number,
    });
  } catch (error) {
    console.error("POST /api/selections/[id]/convert Error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}


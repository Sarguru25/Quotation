import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import dbConnect from "@/lib/db";
import Selection from "@/models/Selection";
import User from "@/models/User";
import { PERMISSIONS, hasPermission } from "@/lib/rbac/permissions";

export async function GET(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userPermissions = session.user.permissions || [];
    const canView = hasPermission(userPermissions, PERMISSIONS.SELECTION.VIEW) ||
                    hasPermission(userPermissions, PERMISSIONS.CUSTOM_QUOTE.VIEW) ||
                    session.user.role === "Admin";
    if (!canView) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await dbConnect();

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, parseInt(searchParams.get("limit") || "20", 10));
    const search = (searchParams.get("search") || "").trim();
    const status = searchParams.get("status") || "all";
    const sortField = searchParams.get("sortField") || "createdAt";
    const sortOrder = searchParams.get("sortOrder") === "asc" ? 1 : -1;

    // Role-based filtering
    let filter = {};
    const canViewAll = hasPermission(userPermissions, PERMISSIONS.SELECTION.VIEW_ALL) || session.user.role === "Admin";

    if (!canViewAll) {
      if (session.user.role === "Manager") {
        // Manager can see their own selections + selections from direct subordinates
        const employees = await User.find({ managerId: session.user.id }).select("_id").lean();
        const employeeIds = employees.map(emp => emp._id);
        filter.$or = [
          { created_by: session.user.id },
          { created_by: { $in: employeeIds } }
        ];
      } else {
        // Standard user only sees their own selections
        filter.created_by = session.user.id;
      }
    }

    // Status filter
    if (status && status !== "all") {
      if (status.toLowerCase() === "pending") {
        filter.status = "Submit for approvel";
      } else {
        filter.status = status;
      }
    }

    // Search filter
    if (search) {
      const searchConditions = [
        { selection_number: { $regex: search, $options: "i" } },
      ];

      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchConditions }];
        delete filter.$or;
      } else {
        filter.$or = searchConditions;
      }
    }

    const skip = (page - 1) * limit;

    const [selections, total, countsAgg] = await Promise.all([
      Selection.find(filter)
        .populate("created_by", "name email")
        .populate("approved_by", "name email")
        .sort({ [sortField]: sortOrder })
        .skip(skip)
        .limit(limit)
        .lean(),
      Selection.countDocuments(filter),
      Selection.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 }
          }
        }
      ])
    ]);

    const counts = {
      all: 0,
      Draft: 0,
      "Submit for approvel": 0,
      Approved: 0,
      Rejected: 0,
    };
    countsAgg.forEach(item => {
      counts[item._id] = item.count;
      counts.all += item.count;
    });

    return NextResponse.json({
      data: selections,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      },
      counts
    });
  } catch (error) {
    console.error("GET /api/selections Error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userPermissions = session.user.permissions || [];
    const canCreate = hasPermission(userPermissions, PERMISSIONS.SELECTION.CREATE) ||
                      hasPermission(userPermissions, PERMISSIONS.CUSTOM_QUOTE.CREATE) ||
                      session.user.role === "Admin";
    if (!canCreate) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await dbConnect();
    const body = await req.json();

    const {
      products = [],
      status,
      isSubmit = false,
    } = body;

    // Calculate totals from products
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

    // Generate serial number: ZIC + 26 (last 2 digits of current year) + 001 (sequence number)
    const yearSuffix = new Date().getFullYear().toString().slice(-2);
    const prefix = `ZIC${yearSuffix}`;
    const regex = new RegExp(`^${prefix}(\\d+)`);

    // Fetch existing selection numbers for this prefix to determine the next numeric sequence
    const existing = await Selection.find({ selection_number: regex }).select("selection_number").lean();
    let maxSeq = 0;
    existing.forEach((doc) => {
      const match = doc.selection_number?.match(regex);
      if (match && match[1]) {
        const num = parseInt(match[1], 10);
        if (num > maxSeq) maxSeq = num;
      }
    });

    const nextSeq = maxSeq + 1;
    const selection_number = `${prefix}${String(nextSeq).padStart(3, "0")}`;

    const finalStatus = (isSubmit || status === "Submit for approvel")
      ? "Submit for approvel"
      : "Draft";

    const selectionData = {
      selection_number,
      year: yearSuffix,
      sequence_number: nextSeq,
      products: processedProducts,
      items_count: processedProducts.length,
      sub_total,
      discount_total,
      total_amount,
      status: finalStatus,
      created_by: session.user.id,
      created_by_name: session.user.name,
    };

    if (finalStatus === "Submit for approvel") {
      selectionData.submitted_at = new Date();
      selectionData.submitted_by = session.user.id;
    }

    const selection = await Selection.create(selectionData);

    return NextResponse.json({
      success: true,
      data: selection,
      message: finalStatus === "Submit for approvel"
        ? `Selection ${selection_number} submitted for approval!`
        : `Selection ${selection_number} saved as draft!`
    }, { status: 201 });
  } catch (error) {
    console.error("POST /api/selections Error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}


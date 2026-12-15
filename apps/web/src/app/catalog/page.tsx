"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  MapPin,
  Pencil,
  Phone,
  Printer,
  Search,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { hasPerm } from "@mr-store/permissions";
import {
  PERMS,
  type Category,
  type CostCenter,
  type Item,
  type ItemVendor,
  type Vendor,
} from "@mr-store/shared-types";
import { AppShell } from "../../components/AppShell";
import {
  BulkSetupPanel,
  type BulkTemplateColumn,
} from "../../components/BulkSetupPanel";
import { useWebAuth } from "../../context/WebAuthContext";

const PRICE_VENDOR_ROLES = new Set(["owner", "admin", "supervisor"]);

const UOM_OPTIONS = [
  "pcs",
  "kg",
  "g",
  "litre",
  "ml",
  "metre",
  "box",
  "pack",
  "roll",
  "cone",
  "drum",
  "set",
];

const ITEM_CLASS_OPTIONS = [
  "intensity",
  "cadence",
  "continuous",
  "batch",
  "overhead",
] as const;

const ISSUE_MODE_OPTIONS = [
  "person",
  "line",
  "machine",
  "department",
] as const;

const ITEM_TYPE_OPTIONS = [
  "consumable",
  "raw_material",
  "semi_finished",
  "finished_good",
  "spare_part",
] as const;
const COST_CENTER_TYPES: CostCenter["type"][] = [
  "line",
  "machine",
  "department",
  "shift",
  "maintenance",
  "office",
];

type CatalogTab = "items" | "qr" | "vendors" | "cost_centers" | "categories";

export default function CatalogPage() {
  const { api, actor, locations, storage, isOnline } = useWebAuth();

  const roleName = (actor?.role_name ?? "").toLowerCase();
  const isPerson = roleName === "person";
  const canSeePrices = PRICE_VENDOR_ROLES.has(roleName);
  const canSeeVendors = PRICE_VENDOR_ROLES.has(roleName);

  const [tab, setTab] = useState<CatalogTab>("items");
  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [costCenters, setCostCenters] = useState<CostCenter[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Search inputs
  const [itemSearch, setItemSearch] = useState("");
  const [vendorSearch, setVendorSearch] = useState("");

  // Create forms
  const [itemName, setItemName] = useState("");
  const [itemUom, setItemUom] = useState("pcs");
  const [itemCatId, setItemCatId] = useState("");
  const [itemVendorId, setItemVendorId] = useState("");
  const [itemRate, setItemRate] = useState("");
  const [itemReorder, setItemReorder] = useState("5");
  const [itemApprovalThreshold, setItemApprovalThreshold] = useState("");

  // Extra Item create fields
  const [showMoreItemFields, setShowMoreItemFields] = useState(false);
  const [itemSku, setItemSku] = useState("");
  const [itemShortName, setItemShortName] = useState("");
  const [itemType, setItemType] = useState<Item["item_type"]>("consumable");
  const [itemClass, setItemClass] = useState<string>("");
  const [itemIssueMode, setItemIssueMode] = useState<string>("");
  const [itemIssueUom, setItemIssueUom] = useState<string>("");
  const [itemConvFactor, setItemConvFactor] = useState("1");

  const [vendorName, setVendorName] = useState("");
  const [vendorPhone, setVendorPhone] = useState("");
  const [vendorGstin, setVendorGstin] = useState("");
  const [vendorAddress, setVendorAddress] = useState("");

  const [ccName, setCcName] = useState("");
  const [ccType, setCcType] = useState<CostCenter["type"]>("line");
  const [ccCode, setCcCode] = useState("");

  // Category create fields
  const [catName, setCatName] = useState("");
  const [catItemClass, setCatItemClass] = useState("");
  const [catIssueMode, setCatIssueMode] = useState("");
  const [catOrder, setCatOrder] = useState("100");

  // Edit modals
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [editItemName, setEditItemName] = useState("");
  const [editItemUom, setEditItemUom] = useState("pcs");
  const [editItemCatId, setEditItemCatId] = useState("");
  const [editItemVendorId, setEditItemVendorId] = useState("");
  const [editItemRate, setEditItemRate] = useState("");
  const [editItemReorder, setEditItemReorder] = useState("0");
  const [editItemThreshold, setEditItemThreshold] = useState("");

  // Extra Item edit fields
  const [editItemSku, setEditItemSku] = useState("");
  const [editItemShortName, setEditItemShortName] = useState("");
  const [editItemType, setEditItemType] = useState<Item["item_type"]>("consumable");
  const [editItemClass, setEditItemClass] = useState<Item["item_class"]>("overhead");
  const [editItemIssueMode, setEditItemIssueMode] = useState<Item["default_issue_mode"]>("department");
  const [editItemIssueUom, setEditItemIssueUom] = useState("pcs");
  const [editItemConvFactor, setEditItemConvFactor] = useState("1");
  const [editItemNotes, setEditItemNotes] = useState("");

  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [editVendorName, setEditVendorName] = useState("");
  const [editVendorPhone, setEditVendorPhone] = useState("");
  const [editVendorGstin, setEditVendorGstin] = useState("");
  const [editVendorAddress, setEditVendorAddress] = useState("");

  const [editingCC, setEditingCC] = useState<CostCenter | null>(null);
  const [editCCName, setEditCCName] = useState("");
  const [editCCType, setEditCCType] = useState<CostCenter["type"]>("line");
  const [editCCCode, setEditCCCode] = useState("");

  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [editCatName, setEditCatName] = useState("");
  // Category edit fields
  const [editCatItemClass, setEditCatItemClass] = useState("");
  const [editCatIssueMode, setEditCatIssueMode] = useState("");
  const [editCatOrder, setEditCatOrder] = useState("100");

  // Item Vendors modal (many vendors per item)
  const [vendorsModalItem, setVendorsModalItem] = useState<Item | null>(null);
  const [itemVendors, setItemVendors] = useState<ItemVendor[]>([]);
  const [selectedVendorCardId, setSelectedVendorCardId] = useState<string | null>(
    null,
  );
  const [linkVendorId, setLinkVendorId] = useState("");
  const [linkVendorRate, setLinkVendorRate] = useState("");
  const [linkVendorLead, setLinkVendorLead] = useState("");
  const [linkVendorPref, setLinkVendorPref] = useState(false);

  // Vendor Items modal (many items per vendor)
  const [itemsModalVendor, setItemsModalVendor] = useState<Vendor | null>(null);
  const [vendorItems, setVendorItems] = useState<ItemVendor[]>([]);
  const [linkItemId, setLinkItemId] = useState("");
  const [linkItemRate, setLinkItemRate] = useState("");
  const [linkItemLead, setLinkItemLead] = useState("");
  const [linkItemPref, setLinkItemPref] = useState(false);

  const perms = actor?.permissions;
  const canItems = hasPerm(perms, PERMS.STORE_ITEM_VIEW);
  const canCats = hasPerm(perms, PERMS.STORE_CATEGORY_VIEW);
  const canVendors = hasPerm(perms, PERMS.STORE_VENDOR_VIEW);
  const canCC = hasPerm(perms, PERMS.STORE_DEPARTMENT_VIEW);

  const catalogTabs = useMemo(() => {
    if (isPerson) {
      return canItems ? ([["items", "Products"]] as const) : [];
    }
    const tabs: Array<readonly [CatalogTab, string]> = [];
    if (canItems) {
      tabs.push(["items", "Items"], ["qr", "Print QR Stickers"]);
    }
    if (canSeeVendors && canVendors) {
      tabs.push(["vendors", "Vendors"]);
    }
    if (canCC) {
      tabs.push(["cost_centers", "Lines / Machines"]);
    }
    if (canCats) {
      tabs.push(["categories", "Categories"]);
    }
    return tabs;
  }, [canCats, canCC, canItems, canSeeVendors, canVendors, isPerson]);

  useEffect(() => {
    if (catalogTabs.length > 0 && !catalogTabs.some(([k]) => k === tab)) {
      setTab(catalogTabs[0][0]);
    }
  }, [catalogTabs, tab]);

  const loadOfflineCatalog = useCallback(async () => {
    const [itList, cats, vds, ccs] = await Promise.all([
      storage.getItems(),
      storage.getCategories(),
      canSeeVendors ? storage.getVendors() : Promise.resolve([]),
      storage.getCostCenters(),
    ]);
    setItems(itList);
    setCategories(cats);
    setVendors(vds);
    setCostCenters(ccs);
  }, [canSeeVendors, storage]);

  const loadAll = useCallback(
    async (qItem?: string) => {
      if (!actor) return;
      if (!isOnline) {
        await loadOfflineCatalog();
        return;
      }
      setErr("");

      const isNetworkError = (reason: unknown) =>
        !(reason instanceof Error && reason.name === "ApiError");

      const shouldFetchVendors = canSeeVendors && canVendors;

      try {
        const [itRes, catRes, vdRes, ccRes] = await Promise.allSettled([
          canItems
            ? api.listItems({ q: qItem?.trim() || undefined, limit: 200 })
            : Promise.resolve(null),
          canCats ? api.listCategories() : Promise.resolve([]),
          shouldFetchVendors ? api.listVendors() : Promise.resolve([]),
          canCC ? api.listCostCenters() : Promise.resolve([]),
        ]);

        const enabledResults = [
          ...(canItems ? [itRes] : []),
          ...(canCats ? [catRes] : []),
          ...(shouldFetchVendors ? [vdRes] : []),
          ...(canCC ? [ccRes] : []),
        ];

        if (
          enabledResults.length > 0 &&
          enabledResults.every((r) => r.status === "rejected" && isNetworkError(r.reason))
        ) {
          await loadOfflineCatalog();
          return;
        }

        if (itRes.status === "fulfilled" && itRes.value) {
          setItems(itRes.value.items);
        }
        if (catRes.status === "fulfilled") {
          setCategories(catRes.value);
        }
        if (vdRes.status === "fulfilled") {
          setVendors(vdRes.value);
        } else if (!shouldFetchVendors) {
          setVendors([]);
        }
        if (ccRes.status === "fulfilled") {
          setCostCenters(ccRes.value);
        }

        const firstErr = enabledResults.find(
          (r): r is PromiseRejectedResult => r.status === "rejected",
        );
        if (firstErr) {
          setErr(
            firstErr.reason instanceof Error
              ? firstErr.reason.message
              : "Failed to load part of catalog",
          );
        }
      } catch (e: unknown) {
        setErr(e instanceof Error ? e.message : "Failed to load catalog");
      }
    },
    [actor, api, canCats, canCC, canItems, canSeeVendors, canVendors, isOnline, loadOfflineCatalog],
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Filtered views
  const filteredItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.name.toLowerCase().includes(q) ||
        it.qr_token.toLowerCase().includes(q) ||
        (it.sku ?? "").toLowerCase().includes(q) ||
        (it.category_name ?? "").toLowerCase().includes(q) ||
        (canSeeVendors && (it.preferred_vendor_name ?? "").toLowerCase().includes(q)),
    );
  }, [canSeeVendors, items, itemSearch]);

  const filteredVendors = useMemo(() => {
    const q = vendorSearch.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        (v.phone ?? "").toLowerCase().includes(q) ||
        (v.gstin ?? "").toLowerCase().includes(q) ||
        (v.address ?? "").toLowerCase().includes(q),
    );
  }, [vendors, vendorSearch]);

  const vendorById = useMemo(() => {
    const map = new Map<string, Vendor>();
    for (const v of vendors) {
      map.set(v.id, v);
    }
    return map;
  }, [vendors]);

  const categoryBulkColumns: BulkTemplateColumn[] = [
    { key: "name", required: true, example: "Threads", notes: "1-100 chars, unique" },
    { key: "default_item_class", example: "cadence", enumValues: ["intensity", "cadence", "continuous", "batch", "overhead"] },
    { key: "default_issue_mode", example: "person", enumValues: ["person", "line", "machine", "department"] },
    { key: "display_order", example: "100", notes: "Optional sort number" },
  ];

  const vendorBulkColumns: BulkTemplateColumn[] = [
    { key: "name", required: true, example: "Shree Balaji Traders", notes: "1-255 chars, unique" },
    { key: "phone", example: "+919876543210" },
    { key: "gstin", example: "06AAAAA0000A1Z5" },
    { key: "address", example: "Sector 17, Yamunanagar" },
  ];

  const firstGodownName = locations[0]?.name ?? "Main Godown";
  const itemBulkColumns: BulkTemplateColumn[] = [
    { key: "name", required: true, example: "Cotton Thread White", notes: "1-255 chars, unique" },
    { key: "base_uom", required: true, example: "cone", enumValues: UOM_OPTIONS },
    { key: "category_name", example: categories[0]?.name ?? "Threads", notes: "Auto-created if new" },
    { key: "preferred_vendor", example: vendors[0]?.name ?? "", notes: "Auto-created if new" },
    { key: "rate", example: "120", notes: "Purchase rate in ₹" },
    { key: "reorder_point", example: "10", notes: "Low stock alert level" },
    { key: "large_issue_qty", example: "50", notes: "Blank = company default, 0 = exempt" },
    { key: "sku", example: "THR-WHT-01" },
    { key: "item_type", example: "consumable", enumValues: ["consumable", "raw_material", "semi_finished", "finished_good", "spare_part"] },    { key: "opening_godown", example: firstGodownName, enumValues: locations.map((l) => l.name), notes: "Optional starting stock godown" },
    { key: "opening_qty", example: "25", notes: "Optional opening qty (>0)" },
  ];

  // ── Item handlers ──────────────────────────────────────────────────────────

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    try {
      await api.createItem({
        name: itemName.trim(),
        short_name: itemShortName.trim() || undefined,
        sku: itemSku.trim() || undefined,
        base_uom: itemUom,
        issue_uom: itemIssueUom || undefined,
        conversion_factor: itemConvFactor ? Number(itemConvFactor) : undefined,
        category_id: itemCatId || undefined,
        preferred_vendor_id: canSeeVendors ? itemVendorId || undefined : undefined,
        item_type: itemType,
        item_class: (itemClass || undefined) as Item["item_class"] | undefined,
        default_issue_mode: (itemIssueMode || undefined) as Item["default_issue_mode"] | undefined,
        reorder_point: Number(itemReorder || 0),
        last_purchase_rate: canSeePrices && itemRate ? Number(itemRate) : undefined,
        approval_threshold_qty:
          itemApprovalThreshold.trim() !== ""
            ? Number(itemApprovalThreshold)
            : undefined,
      });
      setItemName("");
      setItemShortName("");
      setItemSku("");
      setItemRate("");
      setItemVendorId("");
      setItemApprovalThreshold("");
      setItemClass("");
      setItemIssueMode("");
      setItemIssueUom("");
      setItemConvFactor("1");
      setMsg("Item created with QR token.");
      await loadAll(itemSearch);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to create item");
    }
  };

  const openEditItem = (it: Item) => {
    if (!isOnline) {
      setMsg("");
      setErr("This action requires an internet connection.");
      return;
    }
    setEditingItem(it);
    setEditItemName(it.name);
    setEditItemShortName(it.short_name ?? "");
    setEditItemSku(it.sku ?? "");
    setEditItemUom(it.base_uom);
    setEditItemIssueUom(it.issue_uom ?? it.base_uom);
    setEditItemConvFactor(String(it.conversion_factor ?? 1));
    setEditItemType(it.item_type ?? "consumable");
    setEditItemClass(it.item_class ?? "overhead");
    setEditItemIssueMode(it.default_issue_mode ?? "department");
    setEditItemCatId(it.category_id ?? "");
    setEditItemVendorId(it.preferred_vendor_id ?? "");
    setEditItemRate(
      it.last_purchase_rate != null ? String(it.last_purchase_rate) : "",
    );
    setEditItemReorder(String(it.reorder_point ?? 0));
    setEditItemThreshold(
      it.approval_threshold_qty != null
        ? String(it.approval_threshold_qty)
        : "",
    );
    setEditItemNotes(it.notes ?? "");
    setErr("");
    setMsg("");
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    const trimmedThreshold = editItemThreshold.trim();
    try {
      await api.updateItem(editingItem.id, {
        name: editItemName.trim(),
        short_name: editItemShortName.trim() || undefined,
        sku: editItemSku.trim() || undefined,
        base_uom: editItemUom,
        issue_uom: editItemIssueUom || editItemUom,
        conversion_factor: Number(editItemConvFactor || 1),
        item_type: editItemType,
        item_class: editItemClass,
        default_issue_mode: editItemIssueMode,
        category_id: editItemCatId || undefined,
        ...(canSeeVendors
          ? { preferred_vendor_id: editItemVendorId || undefined }
          : {}),
        reorder_point: Number(editItemReorder || 0),
        ...(canSeePrices && editItemRate.trim() !== ""
          ? { last_purchase_rate: Number(editItemRate) }
          : {}),
        notes: editItemNotes.trim() || undefined,
        ...(trimmedThreshold === ""
          ? { clear_approval_threshold_qty: true }
          : { approval_threshold_qty: Number(trimmedThreshold) }),
      });
      setEditingItem(null);
      setMsg("Item updated.");
      await loadAll(itemSearch);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update item");
    }
  };

  // ── Item ↔ Vendor handlers ─────────────────────────────────────────────────

  const openItemVendorsModal = async (it: Item) => {
    if (!canSeeVendors) return;
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setVendorsModalItem(it);
    setSelectedVendorCardId(null);
    setLinkVendorId("");
    setLinkVendorRate("");
    setLinkVendorLead("");
    setLinkVendorPref(false);
    setErr("");
    try {
      const list = await api.listItemVendors(it.id);
      setItemVendors(list);
      if (list.length > 0) {
        setSelectedVendorCardId(list[0].vendor_id);
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load item vendors");
    }
  };

  const handleLinkVendorToItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorsModalItem || !linkVendorId) return;
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    try {
      await api.upsertItemVendor(vendorsModalItem.id, linkVendorId, {
        last_rate:
          linkVendorRate.trim() !== "" ? Number(linkVendorRate) : undefined,
        lead_time_days:
          linkVendorLead.trim() !== "" ? Number(linkVendorLead) : undefined,
        is_preferred: linkVendorPref,
      });
      const linkedId = linkVendorId;
      setLinkVendorId("");
      setLinkVendorRate("");
      setLinkVendorLead("");
      setLinkVendorPref(false);
      const list = await api.listItemVendors(vendorsModalItem.id);
      setItemVendors(list);
      setSelectedVendorCardId(linkedId);
      await loadAll(itemSearch);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to link vendor");
    }
  };

  const handleMakePreferredForItem = async (iv: ItemVendor) => {
    if (!vendorsModalItem) return;
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    try {
      await api.upsertItemVendor(iv.item_id, iv.vendor_id, {
        last_rate: iv.last_rate,
        lead_time_days: iv.lead_time_days,
        is_preferred: true,
      });
      const list = await api.listItemVendors(vendorsModalItem.id);
      setItemVendors(list);
      await loadAll(itemSearch);
    } catch (e: unknown) {
      setErr(
        e instanceof Error ? e.message : "Failed to set preferred vendor",
      );
    }
  };

  const handleRemoveVendorFromItem = async (
    itemId: string,
    vendorId: string,
  ) => {
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    try {
      await api.deleteItemVendor(itemId, vendorId);
      if (vendorsModalItem) {
        setItemVendors(await api.listItemVendors(vendorsModalItem.id));
        if (selectedVendorCardId === vendorId) {
          setSelectedVendorCardId(null);
        }
      }
      if (itemsModalVendor) {
        setVendorItems(await api.listVendorItems(itemsModalVendor.id));
      }
      await loadAll(itemSearch);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to unlink vendor");
    }
  };

  const openVendorItemsModal = async (v: Vendor) => {
    if (!canSeeVendors) return;
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setItemsModalVendor(v);
    setLinkItemId("");
    setLinkItemRate("");
    setLinkItemLead("");
    setLinkItemPref(false);
    setErr("");
    try {
      const list = await api.listVendorItems(v.id);
      setVendorItems(list);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load vendor items");
    }
  };

  const handleLinkItemToVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemsModalVendor || !linkItemId) return;
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    try {
      await api.upsertItemVendor(linkItemId, itemsModalVendor.id, {
        last_rate:
          linkItemRate.trim() !== "" ? Number(linkItemRate) : undefined,
        lead_time_days:
          linkItemLead.trim() !== "" ? Number(linkItemLead) : undefined,
        is_preferred: linkItemPref,
      });
      setLinkItemId("");
      setLinkItemRate("");
      setLinkItemLead("");
      setLinkItemPref(false);
      setVendorItems(await api.listVendorItems(itemsModalVendor.id));
      await loadAll(itemSearch);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to link item to vendor");
    }
  };

  // ── Vendor handlers ────────────────────────────────────────────────────────

  const handleCreateVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    try {
      await api.createVendor({
        name: vendorName.trim(),
        phone: vendorPhone.trim() || undefined,
        gstin: vendorGstin.trim() || undefined,
        address: vendorAddress.trim() || undefined,
      });
      setVendorName("");
      setVendorPhone("");
      setVendorGstin("");
      setVendorAddress("");
      setMsg("Vendor added.");
      await loadAll(itemSearch);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to create vendor");
    }
  };

  const openEditVendor = (v: Vendor) => {
    if (!isOnline) {
      setMsg("");
      setErr("This action requires an internet connection.");
      return;
    }
    setEditingVendor(v);
    setEditVendorName(v.name);
    setEditVendorPhone(v.phone ?? "");
    setEditVendorGstin(v.gstin ?? "");
    setEditVendorAddress(v.address ?? "");
    setErr("");
    setMsg("");
  };

  const handleSaveVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVendor) return;
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    try {
      await api.updateVendor(editingVendor.id, {
        name: editVendorName.trim(),
        phone: editVendorPhone.trim(),
        gstin: editVendorGstin.trim(),
        address: editVendorAddress.trim(),
      });
      setEditingVendor(null);
      setMsg("Vendor updated.");
      await loadAll(itemSearch);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update vendor");
    }
  };

  // ── Cost Center handlers ───────────────────────────────────────────────────

  const handleCreateCC = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    try {
      await api.createCostCenter({
        name: ccName.trim(),
        type: ccType,
        code: ccCode.trim() || undefined,
      });
      setCcName("");
      setCcCode("");
      setMsg("Line / Machine added.");
      await loadAll(itemSearch);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to create cost center");
    }
  };

  const openEditCC = (c: CostCenter) => {
    if (!isOnline) {
      setMsg("");
      setErr("This action requires an internet connection.");
      return;
    }
    setEditingCC(c);
    setEditCCName(c.name);
    setEditCCType(c.type);
    setEditCCCode(c.code ?? "");
    setErr("");
    setMsg("");
  };

  const handleSaveCC = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCC) return;
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    try {
      await api.updateCostCenter(editingCC.id, {
        name: editCCName.trim(),
        type: editCCType,
        code: editCCCode.trim(),
      });
      setEditingCC(null);
      setMsg("Line / Machine updated.");
      await loadAll(itemSearch);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update cost center");
    }
  };

  // ── Category handlers ──────────────────────────────────────────────────────

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    try {
      await api.createCategory({
        name: catName.trim(),
        default_item_class: catItemClass || undefined,
        default_issue_mode: catIssueMode || undefined,
        display_order: catOrder ? Number(catOrder) : 100,
      });
      setCatName("");
      setCatItemClass("");
      setCatIssueMode("");
      setCatOrder("100");
      setMsg("Category added.");
      await loadAll(itemSearch);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to create category");
    }
  };

  const openEditCat = (c: Category) => {
    if (!isOnline) {
      setMsg("");
      setErr("This action requires an internet connection.");
      return;
    }
    setEditingCat(c);
    setEditCatName(c.name);
    setEditCatItemClass(c.default_item_class ?? "");
    setEditCatIssueMode(c.default_issue_mode ?? "");
    setEditCatOrder(String(c.display_order ?? 100));
    setErr("");
    setMsg("");
  };

  const handleSaveCat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCat) return;
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    try {
      await api.updateCategory(editingCat.id, {
        name: editCatName.trim(),
        default_item_class: editCatItemClass || undefined,
        default_issue_mode: editCatIssueMode || undefined,
        display_order: editCatOrder ? Number(editCatOrder) : 100,
      });
      setEditingCat(null);
      setMsg("Category updated.");
      await loadAll(itemSearch);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update category");
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="no-print flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-extrabold text-slate-900">
            {isPerson ? "Products" : "Catalog & QR Stickers"}
          </h1>
          {!isPerson && tab === "qr" && canItems && (
            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-bold"
            >
              <Printer className="w-4 h-4" /> Print QR Stickers
            </button>
          )}
        </div>

        {!isOnline && (
          <div className="no-print p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold">
            Offline mode — browsing cached items, QR stickers, vendors, lines &amp; categories. Creating or editing catalog records requires an internet connection.
          </div>
        )}

        {msg && (
          <div className="no-print p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">
            {msg}
          </div>
        )}
        {err && (
          <div className="no-print p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
            {err}
          </div>
        )}

        <div className="no-print flex flex-wrap gap-2">
          {catalogTabs.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`px-3.5 py-2 rounded-xl text-sm font-bold ${
                tab === k
                  ? "bg-blue-600 text-white"
                  : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ================================================================ */}
        {/* ITEMS                                                            */}
        {/* ================================================================ */}
        {tab === "items" && canItems && (
          <div className="space-y-4">
            {hasPerm(perms, PERMS.STORE_ITEM_CREATE) && (
              <>
                <form
                  onSubmit={handleCreateItem}
                  className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-end gap-3"
                >
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">
                      Item Name
                    </label>
                    <input
                      required
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      placeholder="Cotton Thread White"
                      className="border rounded-lg px-3 py-1.5 text-sm w-48"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">
                      Base UOM
                    </label>
                    <select
                      value={itemUom}
                      onChange={(e) => setItemUom(e.target.value)}
                      className="border rounded-lg px-3 py-1.5 text-sm"
                    >
                      {UOM_OPTIONS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">
                      Category
                    </label>
                    <select
                      value={itemCatId}
                      onChange={(e) => setItemCatId(e.target.value)}
                      className="border rounded-lg px-3 py-1.5 text-sm"
                    >
                      <option value="">None</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {canSeeVendors && (
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">
                        Preferred Vendor
                      </label>
                      <select
                        value={itemVendorId}
                        onChange={(e) => setItemVendorId(e.target.value)}
                        className="border rounded-lg px-3 py-1.5 text-sm"
                      >
                        <option value="">None</option>
                        {vendors.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {canSeePrices && (
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">
                        Rate (₹)
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={itemRate}
                        onChange={(e) => setItemRate(e.target.value)}
                        className="border rounded-lg px-3 py-1.5 text-sm w-24"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">
                      Reorder Pt
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={itemReorder}
                      onChange={(e) => setItemReorder(e.target.value)}
                      className="border rounded-lg px-3 py-1.5 text-sm w-24"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">
                      Large Issue Qty
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={itemApprovalThreshold}
                      onChange={(e) => setItemApprovalThreshold(e.target.value)}
                      placeholder="Default"
                      title="Leave blank to use company default; 0 to exempt"
                      className="border rounded-lg px-3 py-1.5 text-sm w-28"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMoreItemFields((v) => !v)}
                    className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    {showMoreItemFields ? "Hide Extra Fields" : "+ SKU / Type / Class"}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold"
                  >
                    + Add Item
                  </button>

                  {showMoreItemFields && (
                    <div className="w-full flex flex-wrap items-end gap-3 pt-2 border-t border-slate-100">
                      <div>
                        <label className="block text-xs font-bold text-slate-500 mb-1">SKU</label>
                        <input value={itemSku} onChange={(e) => setItemSku(e.target.value)} placeholder="THR-WHT-01" className="border rounded-lg px-3 py-1.5 text-sm w-32" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 mb-1">Short Name</label>
                        <input value={itemShortName} onChange={(e) => setItemShortName(e.target.value)} placeholder="White Thread" className="border rounded-lg px-3 py-1.5 text-sm w-32" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 mb-1">Item Type</label>
                        <select value={itemType} onChange={(e) => setItemType(e.target.value as Item["item_type"])} className="border rounded-lg px-3 py-1.5 text-sm bg-white">
                          {ITEM_TYPE_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 mb-1">Item Class</label>
                        <select value={itemClass} onChange={(e) => setItemClass(e.target.value)} className="border rounded-lg px-3 py-1.5 text-sm bg-white">
                          <option value="">Inherit / overhead</option>
                          {ITEM_CLASS_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 mb-1">Default Issue Mode</label>
                        <select value={itemIssueMode} onChange={(e) => setItemIssueMode(e.target.value)} className="border rounded-lg px-3 py-1.5 text-sm bg-white">
                          <option value="">Inherit / department</option>
                          {ISSUE_MODE_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 mb-1">Issue UOM</label>
                        <select value={itemIssueUom} onChange={(e) => setItemIssueUom(e.target.value)} className="border rounded-lg px-3 py-1.5 text-sm bg-white">
                          <option value="">Same as Base</option>
                          {UOM_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 mb-1">Conv Factor</label>
                        <input type="number" step="any" min="0.0001" value={itemConvFactor} onChange={(e) => setItemConvFactor(e.target.value)} className="border rounded-lg px-3 py-1.5 text-sm w-24" />
                      </div>
                    </div>
                  )}
                </form>

                <BulkSetupPanel
                  title="Bulk Import Items (CSV / Excel)"
                  description="Download the template, fill items (new categories, preferred vendors, and optional opening stock are handled automatically), and upload or paste."
                  fileNamePrefix="mr-store-items"
                  columns={itemBulkColumns}
                  onSubmitCsv={(csv) => api.bulkImportItems(csv)}
                  onPollJob={(id) => api.getBulkSetupJob(id)}
                  onCompleted={() => loadAll(itemSearch)}
                />
              </>
            )}

            {/* Item Search */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadAll(itemSearch);
              }}
              className="bg-white p-3 rounded-2xl border border-slate-200 flex flex-wrap items-center gap-2"
            >
              <Search className="w-4 h-4 text-slate-400 ml-1" />
              <input
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                placeholder={
                  canSeeVendors
                    ? "Search item by name, QR token, SKU, category, or vendor..."
                    : "Search item by name, QR token, SKU, or category..."
                }
                className="flex-1 min-w-52 text-sm outline-none"
              />
              {itemSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setItemSearch("");
                    void loadAll("");
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-600"
                >
                  Clear
                </button>
              )}
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
              >
                Search
              </button>
            </form>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Item</th>
                    <th className="px-4 py-3 text-left">QR Token</th>
                    <th className="px-4 py-3 text-left">UOM</th>
                    <th className="px-4 py-3 text-left">
                      {canSeeVendors ? "Category / Vendor" : "Category"}
                    </th>
                    {canSeePrices && <th className="px-4 py-3 text-right">Last / Avg Rate</th>}
                    <th className="px-4 py-3 text-right">Reorder Pt</th>
                    <th className="px-4 py-3 text-right">Large Issue Limit</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canSeePrices ? 8 : 7}
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        No items match your search.
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((it) => (
                      <tr key={it.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <div className="font-bold">{it.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {it.sku ? `SKU: ${it.sku} • ` : ""}
                            {it.item_type} • {it.item_class} • issue: {it.default_issue_mode}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                          {it.qr_token}
                        </td>
                        <td className="px-4 py-2.5">{it.base_uom}</td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">
                          <div>{it.category_name ?? "—"}</div>
                          {canSeeVendors && it.preferred_vendor_name && (
                            <div className="text-slate-400">
                              {it.preferred_vendor_name}
                            </div>
                          )}
                        </td>
                        {canSeePrices && (
                          <td className="px-4 py-2.5 text-right">
                            {it.moving_avg_rate ?? it.last_purchase_rate ? (
                              `₹${it.moving_avg_rate ?? it.last_purchase_rate}`
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-bold">
                                Missing Rate
                              </span>
                            )}
                          </td>
                        )}
                        <td className="px-4 py-2.5 text-right">
                          {it.reorder_point}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {it.approval_threshold_qty != null ? (
                            it.approval_threshold_qty === 0 ? (
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-xs font-semibold">
                                Exempt (0)
                              </span>
                            ) : (
                              <span className="font-semibold text-slate-800">
                                {it.approval_threshold_qty} {it.base_uom}
                              </span>
                            )
                          ) : (
                            <span className="text-xs text-slate-400">
                              Company Default
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            {canSeeVendors && (
                              <button
                                type="button"
                                onClick={() => void openItemVendorsModal(it)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-blue-600 hover:bg-blue-50"
                              >
                                Vendors
                              </button>
                            )}
                            {hasPerm(perms, PERMS.STORE_ITEM_UPDATE) && (
                              <button
                                type="button"
                                onClick={() => openEditItem(it)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100"
                              >
                                <Pencil className="w-3.5 h-3.5" /> Edit
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* QR STICKERS                                                      */}
        {/* ================================================================ */}
        {!isPerson && tab === "qr" && canItems && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 print-only-grid">
            {items.map((it) => (
              <div
                key={it.id}
                className="bg-white border-2 border-dashed border-slate-300 rounded-xl p-4 flex flex-col items-center text-center"
              >
                <QRCodeSVG value={it.qr_token} size={116} />
                <div className="font-extrabold text-sm text-slate-900 mt-2">
                  {it.name}
                </div>
                <div className="text-xs text-slate-500 font-mono">
                  {it.qr_token} • {it.base_uom}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ================================================================ */}
        {/* VENDORS                                                          */}
        {/* ================================================================ */}
        {!isPerson && tab === "vendors" && canSeeVendors && canVendors && (
          <div className="space-y-4">
            {hasPerm(perms, PERMS.STORE_VENDOR_MANAGE) && (
              <>
                <form
                  onSubmit={handleCreateVendor}
                  className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-end gap-3"
                >
                  <input
                    required
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="Vendor Name"
                    className="border rounded-lg px-3 py-1.5 text-sm"
                  />
                  <input
                    value={vendorPhone}
                    onChange={(e) => setVendorPhone(e.target.value)}
                    placeholder="Phone"
                    className="border rounded-lg px-3 py-1.5 text-sm w-36"
                  />
                  <input
                    value={vendorGstin}
                    onChange={(e) => setVendorGstin(e.target.value)}
                    placeholder="GSTIN (optional)"
                    className="border rounded-lg px-3 py-1.5 text-sm w-40"
                  />
                  <input
                    value={vendorAddress}
                    onChange={(e) => setVendorAddress(e.target.value)}
                    placeholder="Address (optional)"
                    className="border rounded-lg px-3 py-1.5 text-sm w-52"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold"
                  >
                    + Add Vendor
                  </button>
                </form>

                <BulkSetupPanel
                  title="Bulk Import Vendors (CSV / Excel)"
                  description="Upload or paste multiple vendors at once. Duplicate vendor names are skipped/reported."
                  fileNamePrefix="mr-store-vendors"
                  columns={vendorBulkColumns}
                  onSubmitCsv={(csv) => api.bulkImportVendors(csv)}
                  onPollJob={(id) => api.getBulkSetupJob(id)}
                  onCompleted={() => loadAll(itemSearch)}
                />
              </>
            )}

            {/* Vendor Search */}
            <div className="bg-white p-3 rounded-2xl border border-slate-200 flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400 ml-1" />
              <input
                value={vendorSearch}
                onChange={(e) => setVendorSearch(e.target.value)}
                placeholder="Search vendor by name, phone, GSTIN, or address..."
                className="flex-1 text-sm outline-none"
              />
              {vendorSearch && (
                <button
                  type="button"
                  onClick={() => setVendorSearch("")}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-600"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Vendor Name</th>
                    <th className="px-4 py-3 text-left">Phone</th>
                    <th className="px-4 py-3 text-left">GSTIN</th>
                    <th className="px-4 py-3 text-left">Address</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredVendors.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        No vendors found.
                      </td>
                    </tr>
                  ) : (
                    filteredVendors.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-bold">{v.name}</td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {v.phone ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 text-xs font-mono text-slate-600">
                          {v.gstin ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-500">
                          {v.address ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void openVendorItemsModal(v)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-blue-600 hover:bg-blue-50"
                            >
                              Items
                            </button>
                            {hasPerm(perms, PERMS.STORE_VENDOR_MANAGE) && (
                              <button
                                type="button"
                                onClick={() => openEditVendor(v)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100"
                              >
                                <Pencil className="w-3.5 h-3.5" /> Edit
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* LINES / MACHINES (COST CENTERS)                                  */}
        {/* ================================================================ */}
        {!isPerson && tab === "cost_centers" && canCC && (
          <div className="space-y-4">
            {hasPerm(perms, PERMS.STORE_DEPARTMENT_MANAGE) && (
              <form
                onSubmit={handleCreateCC}
                className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-end gap-3"
              >
                <input
                  required
                  value={ccName}
                  onChange={(e) => setCcName(e.target.value)}
                  placeholder="Line / Machine Name"
                  className="border rounded-lg px-3 py-1.5 text-sm"
                />
                <select
                  value={ccType}
                  onChange={(e) =>
                    setCcType(e.target.value as CostCenter["type"])
                  }
                  className="border rounded-lg px-3 py-1.5 text-sm capitalize"
                >
                  {COST_CENTER_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  value={ccCode}
                  onChange={(e) => setCcCode(e.target.value)}
                  placeholder="Code (optional)"
                  className="border rounded-lg px-3 py-1.5 text-sm w-32"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold"
                >
                  + Add
                </button>
              </form>
            )}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Name</th>
                    <th className="px-4 py-3 text-left">Type</th>
                    <th className="px-4 py-3 text-left">Code</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {costCenters.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-bold">{c.name}</td>
                      <td className="px-4 py-2.5 text-xs uppercase font-bold text-slate-500">
                        {c.type}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-mono text-slate-500">
                        {c.code ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {hasPerm(perms, PERMS.STORE_DEPARTMENT_MANAGE) && (
                          <button
                            type="button"
                            onClick={() => openEditCC(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* CATEGORIES                                                       */}
        {/* ================================================================ */}
        {!isPerson && tab === "categories" && canCats && (
          <div className="space-y-4">
            <p className="text-xs text-slate-500">
              Group items by type (e.g. Threads, Fasteners, Packing, Spare Parts) and set default item class &amp; issue mode.
            </p>
            {hasPerm(perms, PERMS.STORE_CATEGORY_MANAGE) && (
              <>
                <form
                  onSubmit={handleCreateCategory}
                  className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-end gap-3"
                >
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">
                      Category Name *
                    </label>
                    <input
                      required
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      placeholder="Category Name (e.g. Threads)"
                      className="border rounded-lg px-3 py-1.5 text-sm w-52"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">
                      Default Item Class
                    </label>
                    <select
                      value={catItemClass}
                      onChange={(e) => setCatItemClass(e.target.value)}
                      className="border rounded-lg px-3 py-1.5 text-sm bg-white"
                    >
                      <option value="">None (overhead)</option>
                      {ITEM_CLASS_OPTIONS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">
                      Default Issue Mode
                    </label>
                    <select
                      value={catIssueMode}
                      onChange={(e) => setCatIssueMode(e.target.value)}
                      className="border rounded-lg px-3 py-1.5 text-sm bg-white"
                    >
                      <option value="">None (department)</option>
                      {ISSUE_MODE_OPTIONS.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">
                      Order
                    </label>
                    <input
                      type="number"
                      value={catOrder}
                      onChange={(e) => setCatOrder(e.target.value)}
                      className="border rounded-lg px-3 py-1.5 text-sm w-20"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold"
                  >
                    + Add Category
                  </button>
                </form>

                <BulkSetupPanel
                  title="Bulk Import Categories (Excel / CSV)"
                  description="Upload or paste multiple item categories at once."
                  fileNamePrefix="mr-store-categories"
                  columns={categoryBulkColumns}
                  onSubmitCsv={(csv) => api.bulkImportCategories(csv)}
                  onPollJob={(id) => api.getBulkSetupJob(id)}
                  onCompleted={() => loadAll(itemSearch)}
                />
              </>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Category Name</th>
                    <th className="px-4 py-3 text-left">Default Class</th>
                    <th className="px-4 py-3 text-left">Default Issue Mode</th>
                    <th className="px-4 py-3 text-right">Order</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {categories.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-bold">{c.name}</td>
                      <td className="px-4 py-2.5 text-xs uppercase text-slate-600">
                        {c.default_item_class ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 text-xs uppercase text-slate-600">
                        {c.default_issue_mode ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-500">
                        {c.display_order}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {hasPerm(perms, PERMS.STORE_CATEGORY_MANAGE) && (
                          <button
                            type="button"
                            onClick={() => openEditCat(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ================================================================== */}
      {/* ITEM VENDORS MODAL (CLICKABLE VENDOR CARDS WITH DETAILS)           */}
      {/* ================================================================== */}
      {canSeeVendors && vendorsModalItem && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-lg font-extrabold">
                  Vendors for {vendorsModalItem.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Click any vendor card to view their phone number and contact
                  details.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVendorsModalItem(null)}
                className="text-sm font-bold text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>

            {hasPerm(perms, PERMS.STORE_ITEM_UPDATE) && (
              <form
                onSubmit={handleLinkVendorToItem}
                className="bg-slate-50 p-3 rounded-xl flex flex-wrap items-end gap-2"
              >
                <select
                  required
                  value={linkVendorId}
                  onChange={(e) => setLinkVendorId(e.target.value)}
                  className="border rounded-lg px-2.5 py-1.5 text-sm bg-white flex-1 min-w-40"
                >
                  <option value="">Select vendor...</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={linkVendorRate}
                  onChange={(e) => setLinkVendorRate(e.target.value)}
                  placeholder="Rate (₹)"
                  className="border rounded-lg px-2.5 py-1.5 text-sm w-24 bg-white"
                />
                <input
                  type="number"
                  min="0"
                  value={linkVendorLead}
                  onChange={(e) => setLinkVendorLead(e.target.value)}
                  placeholder="Lead days"
                  className="border rounded-lg px-2.5 py-1.5 text-sm w-24 bg-white"
                />
                <label className="flex items-center gap-1.5 text-xs font-semibold px-1 py-1.5">
                  <input
                    type="checkbox"
                    checked={linkVendorPref}
                    onChange={(e) => setLinkVendorPref(e.target.checked)}
                  />
                  Preferred
                </label>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold"
                >
                  + Link
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 gap-3">
              {itemVendors.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">
                  No vendors linked yet.
                </p>
              ) : (
                itemVendors.map((iv) => {
                  const vendorDetails = vendorById.get(iv.vendor_id);
                  const isOpen = selectedVendorCardId === iv.vendor_id;

                  return (
                    <div
                      key={iv.vendor_id}
                      onClick={() =>
                        setSelectedVendorCardId(isOpen ? null : iv.vendor_id)
                      }
                      className={`rounded-xl border p-3.5 cursor-pointer transition-colors ${
                        isOpen
                          ? "border-blue-400 bg-blue-50/40"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">
                            {iv.vendor_name}
                          </span>
                          {iv.is_preferred && (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-xs font-bold">
                              Preferred
                            </span>
                          )}
                          {isOpen ? (
                            <ChevronUp className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          )}
                        </div>

                        <div
                          className="flex items-center gap-3 text-xs"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-slate-600 font-semibold">
                            {iv.last_rate != null ? `₹${iv.last_rate}` : "No rate"}
                            {iv.lead_time_days != null
                              ? ` • ${iv.lead_time_days}d`
                              : ""}
                          </span>
                          {hasPerm(perms, PERMS.STORE_ITEM_UPDATE) && (
                            <>
                              {!iv.is_preferred && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleMakePreferredForItem(iv)
                                  }
                                  className="font-bold text-blue-600 hover:underline"
                                >
                                  Make Preferred
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  void handleRemoveVendorFromItem(
                                    iv.item_id,
                                    iv.vendor_id,
                                  )
                                }
                                className="font-bold text-red-600 hover:underline"
                              >
                                Remove
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {isOpen && (
                        <div className="mt-3 pt-3 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700">
                          <div className="flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            <span className="font-semibold">Phone:</span>
                            {vendorDetails?.phone ? (
                              <a
                                href={`tel:${vendorDetails.phone}`}
                                onClick={(e) => e.stopPropagation()}
                                className="text-blue-600 font-bold hover:underline"
                              >
                                {vendorDetails.phone}
                              </a>
                            ) : (
                              <span className="text-slate-400">Not added</span>
                            )}
                          </div>
                          <div>
                            <span className="font-semibold">GSTIN:</span>{" "}
                            <span className="font-mono">
                              {vendorDetails?.gstin ?? "—"}
                            </span>
                          </div>
                          <div className="sm:col-span-2 flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                            <span>
                              <span className="font-semibold">Address:</span>{" "}
                              {vendorDetails?.address ?? "—"}
                            </span>
                          </div>
                          <div>
                            <span className="font-semibold">Last Rate:</span>{" "}
                            {iv.last_rate != null ? `₹${iv.last_rate}` : "—"}
                          </div>
                          <div>
                            <span className="font-semibold">
                              Last Purchased:
                            </span>{" "}
                            {iv.last_purchase_at
                              ? new Date(
                                  iv.last_purchase_at,
                                ).toLocaleDateString()
                              : "—"}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* VENDOR ITEMS MODAL                                                 */}
      {/* ================================================================== */}
      {canSeeVendors && itemsModalVendor && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start gap-3">
              <div>
                <h2 className="text-lg font-extrabold">
                  Items supplied by {itemsModalVendor.name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {itemsModalVendor.phone
                    ? `Phone: ${itemsModalVendor.phone}`
                    : "No phone"}{" "}
                  {itemsModalVendor.gstin
                    ? `• GSTIN: ${itemsModalVendor.gstin}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setItemsModalVendor(null)}
                className="text-sm font-bold text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>

            {hasPerm(perms, PERMS.STORE_VENDOR_MANAGE) && (
              <form
                onSubmit={handleLinkItemToVendor}
                className="bg-slate-50 p-3 rounded-xl flex flex-wrap items-end gap-2"
              >
                <select
                  required
                  value={linkItemId}
                  onChange={(e) => setLinkItemId(e.target.value)}
                  className="border rounded-lg px-2.5 py-1.5 text-sm bg-white flex-1 min-w-40"
                >
                  <option value="">Select item...</option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} ({it.base_uom})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={linkItemRate}
                  onChange={(e) => setLinkItemRate(e.target.value)}
                  placeholder="Rate (₹)"
                  className="border rounded-lg px-2.5 py-1.5 text-sm w-24 bg-white"
                />
                <input
                  type="number"
                  min="0"
                  value={linkItemLead}
                  onChange={(e) => setLinkItemLead(e.target.value)}
                  placeholder="Lead days"
                  className="border rounded-lg px-2.5 py-1.5 text-sm w-24 bg-white"
                />
                <label className="flex items-center gap-1.5 text-xs font-semibold px-1 py-1.5">
                  <input
                    type="checkbox"
                    checked={linkItemPref}
                    onChange={(e) => setLinkItemPref(e.target.checked)}
                  />
                  Preferred
                </label>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold"
                >
                  + Link
                </button>
              </form>
            )}

            <div className="divide-y divide-slate-100">
              {vendorItems.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">
                  No items linked to this vendor yet.
                </p>
              ) : (
                vendorItems.map((iv) => (
                  <div
                    key={iv.item_id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <span className="font-bold">
                        {iv.item_name} ({iv.base_uom})
                      </span>
                      {iv.is_preferred && (
                        <span className="ml-2 px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-xs font-bold">
                          Preferred
                        </span>
                      )}
                      <div className="text-xs text-slate-500">
                        Rate: {iv.last_rate != null ? `₹${iv.last_rate}` : "—"}{" "}
                        • Lead:{" "}
                        {iv.lead_time_days != null
                          ? `${iv.lead_time_days}d`
                          : "—"}
                      </div>
                    </div>
                    {hasPerm(perms, PERMS.STORE_VENDOR_MANAGE) && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleRemoveVendorFromItem(
                            iv.item_id,
                            iv.vendor_id,
                          )
                        }
                        className="text-xs font-bold text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* EDIT MODALS                                                        */}
      {/* ================================================================== */}

      {editingItem && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSaveItem}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h2 className="text-lg font-extrabold">Edit Item</h2>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Item Name
              </label>
              <input
                required
                value={editItemName}
                onChange={(e) => setEditItemName(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  SKU
                </label>
                <input
                  value={editItemSku}
                  onChange={(e) => setEditItemSku(e.target.value)}
                  placeholder="Optional"
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Short Name
                </label>
                <input
                  value={editItemShortName}
                  onChange={(e) => setEditItemShortName(e.target.value)}
                  placeholder="Optional"
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Base UOM
                </label>
                <select
                  value={editItemUom}
                  onChange={(e) => setEditItemUom(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  {UOM_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Issue UOM
                </label>
                <select
                  value={editItemIssueUom}
                  onChange={(e) => setEditItemIssueUom(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  {UOM_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Conv Factor
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  value={editItemConvFactor}
                  onChange={(e) => setEditItemConvFactor(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Item Type
                </label>
                <select
                  value={editItemType}
                  onChange={(e) =>
                    setEditItemType(e.target.value as Item["item_type"])
                  }
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  {ITEM_TYPE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Item Class
                </label>
                <select
                  value={editItemClass}
                  onChange={(e) =>
                    setEditItemClass(e.target.value as Item["item_class"])
                  }
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  {ITEM_CLASS_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Default Issue Mode
                </label>
                <select
                  value={editItemIssueMode}
                  onChange={(e) =>
                    setEditItemIssueMode(
                      e.target.value as Item["default_issue_mode"],
                    )
                  }
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  {ISSUE_MODE_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className={`grid ${canSeeVendors ? "grid-cols-2" : "grid-cols-1"} gap-3`}>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Category
                </label>
                <select
                  value={editItemCatId}
                  onChange={(e) => setEditItemCatId(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="">None</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              {canSeeVendors && (
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Preferred Vendor
                  </label>
                  <select
                    value={editItemVendorId}
                    onChange={(e) => setEditItemVendorId(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="">None</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className={`grid ${canSeePrices ? "grid-cols-2" : "grid-cols-1"} gap-3`}>
              {canSeePrices && (
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Rate (₹)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editItemRate}
                    onChange={(e) => setEditItemRate(e.target.value)}
                    placeholder="Optional"
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Reorder Pt ({editItemUom})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={editItemReorder}
                  onChange={(e) => setEditItemReorder(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Large Issue Qty Limit ({editItemUom})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={editItemThreshold}
                onChange={(e) => setEditItemThreshold(e.target.value)}
                placeholder="Blank = Company Default, 0 = Exempt"
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
              <p className="text-xs text-slate-400 mt-1">
                Leave blank to inherit company default, or enter 0 to exempt
                this item.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Notes
              </label>
              <textarea
                rows={2}
                value={editItemNotes}
                onChange={(e) => setEditItemNotes(e.target.value)}
                placeholder="Optional notes"
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="flex-1 py-2 rounded-xl border border-slate-300 font-bold text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-blue-600 text-white font-bold text-sm"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {editingVendor && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSaveVendor}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h2 className="text-lg font-extrabold">Edit Vendor</h2>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Vendor Name
              </label>
              <input
                required
                value={editVendorName}
                onChange={(e) => setEditVendorName(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Phone
              </label>
              <input
                value={editVendorPhone}
                onChange={(e) => setEditVendorPhone(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                GSTIN
              </label>
              <input
                value={editVendorGstin}
                onChange={(e) => setEditVendorGstin(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Address
              </label>
              <input
                value={editVendorAddress}
                onChange={(e) => setEditVendorAddress(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingVendor(null)}
                className="flex-1 py-2 rounded-xl border border-slate-300 font-bold text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-blue-600 text-white font-bold text-sm"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {editingCC && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSaveCC}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h2 className="text-lg font-extrabold">Edit Line / Machine</h2>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Name
              </label>
              <input
                required
                value={editCCName}
                onChange={(e) => setEditCCName(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Type
              </label>
              <select
                value={editCCType}
                onChange={(e) =>
                  setEditCCType(e.target.value as CostCenter["type"])
                }
                className="w-full border rounded-lg px-3 py-2 text-sm capitalize"
              >
                {COST_CENTER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Code
              </label>
              <input
                value={editCCCode}
                onChange={(e) => setEditCCCode(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCC(null)}
                className="flex-1 py-2 rounded-xl border border-slate-300 font-bold text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-blue-600 text-white font-bold text-sm"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {editingCat && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSaveCat}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h2 className="text-lg font-extrabold">Edit Category</h2>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Category Name
              </label>
              <input
                required
                value={editCatName}
                onChange={(e) => setEditCatName(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Default Item Class
                </label>
                <select
                  value={editCatItemClass}
                  onChange={(e) => setEditCatItemClass(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="">None</option>
                  {ITEM_CLASS_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Default Issue Mode
                </label>
                <select
                  value={editCatIssueMode}
                  onChange={(e) => setEditCatIssueMode(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="">None</option>
                  {ISSUE_MODE_OPTIONS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Display Order
              </label>
              <input
                type="number"
                value={editCatOrder}
                onChange={(e) => setEditCatOrder(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCat(null)}
                className="flex-1 py-2 rounded-xl border border-slate-300 font-bold text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-blue-600 text-white font-bold text-sm"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
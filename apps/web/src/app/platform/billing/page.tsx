"use client";

import React, { useCallback, useEffect, useState } from "react";
import type {
  PlatformCoupon,
  PlatformPlan,
} from "@mr-store/shared-types";

import { PlatformShell } from "../../../components/PlatformShell";
import { usePlatformAuth } from "../../../context/PlatformAuthContext";

type CouponFilter = "active" | "inactive" | "all";

export default function PlatformBillingPage() {
  const { api, actor } = usePlatformAuth();

  const [plans, setPlans] = useState<PlatformPlan[]>([]);
  const [coupons, setCoupons] = useState<PlatformCoupon[]>([]);

  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<
    "percent" | "fixed_amount"
  >("percent");
  const [discountValue, setDiscountValue] = useState("20");

  const [couponFilter, setCouponFilter] =
    useState<CouponFilter>("active");

  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [updatingCouponID, setUpdatingCouponID] =
    useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!actor) return;

    try {
      setErr("");

      const [p, c] = await Promise.all([
        api.listPlans(),
        api.listCoupons(couponFilter),
      ]);

      setPlans(p);
      setCoupons(c);
    } catch (e: unknown) {
      setErr(
        e instanceof Error
          ? e.message
          : "Failed to load billing catalog"
      );
    } finally {
      setLoading(false);
    }
  }, [actor, api, couponFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateCoupon = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    setErr("");
    setMsg("");

    const normalizedCode = code.trim().toUpperCase();
    const value = Number(discountValue);

    if (!normalizedCode) {
      setErr("Coupon code is required.");
      return;
    }

    if (!Number.isFinite(value) || value <= 0) {
      setErr("Discount value must be greater than zero.");
      return;
    }

    if (discountType === "percent" && value > 100) {
      setErr("Percentage discount cannot exceed 100%.");
      return;
    }

    setCreating(true);

    try {
      await api.createCoupon({
        code: normalizedCode,
        discount_type: discountType,
        discount_value: value,
        applicable_plan_codes: ["store"],
      });

      setCode("");
      setDiscountValue("20");

      setMsg(`Coupon ${normalizedCode} created successfully.`);

      await loadAll();
    } catch (e: unknown) {
      setErr(
        e instanceof Error
          ? e.message
          : "Failed to create coupon"
      );
    } finally {
      setCreating(false);
    }
  };

  const handleCouponStatusChange = async (
    coupon: PlatformCoupon
  ) => {
    if (updatingCouponID !== null) return;

    const nextStatus = !coupon.is_active;

    const confirmed = window.confirm(
      `Are you sure you want to ${
        nextStatus ? "activate" : "deactivate"
      } ${coupon.code}?\n\n` +
        (
          nextStatus
            ? "This coupon will become eligible for new billing transactions, subject to its validity and redemption limits."
            : "This coupon will no longer be eligible for new billing transactions."
        ) +
        "\n\nExisting redemption history and redemption counts will remain unchanged."
    );

    if (!confirmed) return;

    setErr("");
    setMsg("");
    setUpdatingCouponID(coupon.coupon_id);

    try {
      await api.updateCouponStatus(
        coupon.coupon_id,
        nextStatus
      );

      setMsg(
        `Coupon ${coupon.code} has been ${
          nextStatus ? "activated" : "deactivated"
        } successfully.`
      );

      await loadAll();
    } catch (e: unknown) {
      setErr(
        e instanceof Error
          ? e.message
          : "Failed to update coupon status"
      );
    } finally {
      setUpdatingCouponID(null);
    }
  };

  const activeCoupons = coupons.filter(
    (c) => c.is_active
  ).length;

  const inactiveCoupons = coupons.filter(
    (c) => !c.is_active
  ).length;

  return (
    <PlatformShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Plans & Promo Coupons
          </h1>

          <p className="text-sm text-slate-500 mt-1">
            Manage subscription pricing (₹500/godown/month) and promotional discounts.
          </p>
        </div>

        {msg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">
            {msg}
          </div>
        )}

        {err && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
            {err}
          </div>
        )}

        {/* Subscription Plans */}
        <section className="space-y-3">
          <div>
            <h2 className="font-bold text-slate-900">
              Subscription Plan
            </h2>

            <p className="text-xs text-slate-500">
              Per-godown location pricing and included features.
            </p>
          </div>

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              Loading plans...
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {plans.map((p) => {
                const isPerLoc =
                  p.pricing_model === "per_location" ||
                  p.max_locations === 1;
                return (
                  <div
                    key={p.code}
                    className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
                  >
                    <div className="flex justify-between items-center gap-2">
                      <span className="font-extrabold text-lg text-slate-900">
                        {p.name}
                      </span>

                      <span className="text-xs font-mono uppercase bg-indigo-50 text-indigo-700 px-2 py-1 rounded">
                        {p.code}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500">
                      {p.description}
                    </p>

                    <div className="text-xl font-extrabold text-slate-900">
                      ₹{p.price_monthly_inr}
                      {isPerLoc ? "/godown/mo" : "/mo"}

                      <span className="text-xs font-semibold text-slate-500 ml-1.5">
                        (₹{p.price_yearly_inr}
                        {isPerLoc ? "/godown/yr" : "/yr"})
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 pt-3 border-t space-y-2">
                      <div>
                        Users:{" "}
                        {p.max_users === -1
                          ? "Unlimited"
                          : p.max_users}
                        {" • "}
                        Godowns:{" "}
                        {isPerLoc
                          ? `${p.max_locations} per paid slot`
                          : p.max_locations === -1
                            ? "Unlimited"
                            : p.max_locations}
                        {" • "}
                        Items:{" "}
                        {p.max_items === -1
                          ? "Unlimited"
                          : p.max_items}
                      </div>

                      <div>
                        <span className="font-semibold">
                          Features:
                        </span>{" "}
                        {Object.entries(p.features)
                          .filter(([, v]) => v)
                          .map(([k]) => k)
                          .join(", ") || "Basic only"}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Coupons */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-900">
                Promo Coupons
              </h2>

              <p className="text-xs text-slate-500 mt-1">
                Create, activate and deactivate promotional coupon codes.
              </p>
            </div>

            <div className="flex gap-2 text-xs font-semibold">
              <span className="px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700">
                {activeCoupons} Active
              </span>

              <span className="px-3 py-1.5 rounded-full bg-slate-100 text-slate-600">
                {inactiveCoupons} Inactive
              </span>
            </div>
          </div>

          <form
            onSubmit={handleCreateCoupon}
            className="bg-slate-50 border border-slate-200 rounded-xl p-4"
          >
            <h3 className="text-sm font-bold text-slate-800 mb-3">
              Create New Coupon
            </h3>

            <div className="flex flex-wrap gap-3 items-end">
              <div className="flex-1 min-w-[150px]">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Coupon Code
                </label>

                <input
                  required
                  minLength={3}
                  maxLength={50}
                  value={code}
                  onChange={(e) =>
                    setCode(e.target.value.toUpperCase())
                  }
                  placeholder="E.G. LAUNCH20"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm uppercase outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Discount Type
                </label>

                <select
                  value={discountType}
                  onChange={(e) =>
                    setDiscountType(
                      e.target.value as
                        | "percent"
                        | "fixed_amount"
                    )
                  }
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="percent">
                    Percent (%)
                  </option>
                  <option value="fixed_amount">
                    Fixed (₹)
                  </option>
                </select>
              </div>

              <div className="w-28">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Discount
                </label>

                <input
                  type="number"
                  min="0.01"
                  max={
                    discountType === "percent"
                      ? 100
                      : undefined
                  }
                  step="any"
                  required
                  value={discountValue}
                  onChange={(e) =>
                    setDiscountValue(e.target.value)
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {creating
                  ? "Creating..."
                  : "+ Create Coupon"}
              </button>
            </div>

            <p className="text-xs text-slate-500 mt-3">
              New coupons apply to the Store (₹500/godown) plan.
            </p>
          </form>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-sm font-bold text-slate-800">
                Coupon List
              </h3>

              <div className="flex flex-wrap gap-2">
                {(
                  ["active", "inactive", "all"] as const
                ).map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setCouponFilter(filter)}
                    className={`rounded-lg px-3 py-2 text-xs font-bold capitalize transition-colors ${
                      couponFilter === filter
                        ? "bg-slate-900 text-white"
                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {filter === "all"
                      ? "All Coupons"
                      : `${filter} Coupons`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between mb-3">
              <span className="text-xs text-slate-500">
                Showing {coupons.length}{" "}
                {couponFilter === "all"
                  ? "coupons"
                  : `${couponFilter} coupons`}
              </span>
            </div>

            {loading ? (
              <div className="py-8 text-center text-sm text-slate-500">
                Loading coupons...
              </div>
            ) : coupons.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl">
                <p className="text-sm font-semibold text-slate-600">
                  No {couponFilter === "all"
                    ? ""
                    : `${couponFilter} `}
                  coupons found.
                </p>

                <p className="text-xs text-slate-400 mt-1">
                  {couponFilter === "active"
                    ? "There are currently no active coupons."
                    : couponFilter === "inactive"
                      ? "There are currently no inactive coupons."
                      : "Create your first promotional coupon above."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {coupons.map((c) => (
                  <div
                    key={c.coupon_id}
                    className="py-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-slate-900">
                          {c.code}
                        </span>

                        <span className="text-xs text-slate-500">
                          (
                          {c.discount_type === "percent"
                            ? `${c.discount_value}% off`
                            : `₹${c.discount_value} off`}
                          )
                        </span>

                        <span
                          className={`text-[10px] font-extrabold px-2 py-1 rounded-full ${
                            c.is_active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {c.is_active
                            ? "ACTIVE"
                            : "INACTIVE"}
                        </span>
                      </div>

                      {c.description && (
                        <p className="text-xs text-slate-500">
                          {c.description}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span>
                          Redeemed:{" "}
                          <strong className="text-slate-700">
                            {c.current_redemptions}
                          </strong>
                        </span>

                        {c.max_redemptions != null && (
                          <span>
                            Max redemptions:{" "}
                            <strong className="text-slate-700">
                              {c.max_redemptions}
                            </strong>
                          </span>
                        )}

                        {c.applicable_plan_codes?.length ? (
                          <span>
                            Plans:{" "}
                            {c.applicable_plan_codes.join(", ")}
                          </span>
                        ) : null}
                      </div>

                      {!c.is_active && (
                        <p className="text-xs text-red-600 font-medium">
                          This coupon is not eligible for new billing transactions.
                        </p>
                      )}
                    </div>

                    <div className="shrink-0">
                      <button
                        type="button"
                        disabled={
                          updatingCouponID !== null
                        }
                        onClick={() =>
                          void handleCouponStatusChange(c)
                        }
                        className={`px-3 py-2 rounded-lg border text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed ${
                          c.is_active
                            ? "border-red-200 bg-white text-red-600 hover:bg-red-50"
                            : "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50"
                        }`}
                      >
                        {updatingCouponID === c.coupon_id
                          ? "Updating..."
                          : c.is_active
                            ? "Deactivate"
                            : "Activate"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </PlatformShell>
  );
}

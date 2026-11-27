"use client";

import React, { useEffect, useMemo, useState } from "react";

export interface PickerProduct {
  id: string;
  name: string;
  casNumber?: string | null;
  category?: { name: string } | null;
}

const OTHER = "__other__";

/**
 * Drop-down of the active products in the Product Master (grouped by category, narrowed to the
 * selected category), with "Other" for anything not listed, which then shows a text box.
 */
export function ProductPicker({
  products,
  category,
  value,
  onChange,
  selectClassName,
  inputClassName,
  required,
  id,
}: {
  products: PickerProduct[];
  category?: string;
  value: string;
  onChange: (name: string, product: PickerProduct | null) => void;
  selectClassName: string;
  inputClassName: string;
  required?: boolean;
  id?: string;
}) {
  const shown = useMemo(() => (category ? products.filter((p) => p.category?.name === category) : products), [products, category]);
  const inList = useMemo(() => products.find((p) => p.name.toLowerCase() === value.trim().toLowerCase()) || null, [products, value]);
  const [other, setOther] = useState(false);
  // A value that isn't a product (typed earlier, or pre-filled) shows in the text box
  useEffect(() => {
    if (value.trim() && !inList && products.length) setOther(true);
  }, [value, inList, products.length]);

  const groups = useMemo(() => {
    const m = new Map<string, PickerProduct[]>();
    for (const p of shown) {
      const k = p.category?.name || "Products";
      m.set(k, [...(m.get(k) || []), p]);
    }
    const order = ["APIs", "Intermediates", "Excipients", "Impurities", "Specialty Chemicals", "Pellets"];
    const rank = (g: string) => (order.indexOf(g) === -1 ? 99 : order.indexOf(g));
    return Array.from(m.entries()).sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]));
  }, [shown]);

  const selectValue = other ? OTHER : inList ? inList.id : "";

  return (
    <div className="space-y-2">
      <select
        id={id}
        className={selectClassName}
        value={selectValue}
        required={required && !other}
        onChange={(e) => {
          if (e.target.value === OTHER) {
            setOther(true);
            onChange("", null);
            return;
          }
          setOther(false);
          const p = products.find((x) => x.id === e.target.value) || null;
          onChange(p ? p.name : "", p);
        }}
      >
        <option value="">{products.length ? (category ? `Select a product in ${category}…` : "Select a product…") : "Loading products…"}</option>
        {groups.map(([g, list]) => (
          <optgroup key={g} label={`${g} (${list.length})`}>
            {list.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.casNumber ? ` — CAS ${p.casNumber}` : ""}
              </option>
            ))}
          </optgroup>
        ))}
        <option value={OTHER}>Other — product not in the list (type it)</option>
      </select>
      {other && (
        <input
          className={inputClassName}
          value={value}
          onChange={(e) => onChange(e.target.value, null)}
          placeholder="Type the product name or CAS number"
          required={required}
          minLength={2}
          autoFocus
        />
      )}
    </div>
  );
}

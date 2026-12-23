"use client";

import { useEffect, useState } from "react";
import type { DemoRecord } from "../workspace/mock-data";
import type { ApiChallan } from "./challan-api";
import { ChallanCreate } from "./ChallanCreate";
import { ChallanList } from "./ChallanList";
import { ChallanPrintout } from "./ChallanPrintout";
import type { ChallanStamp } from "./challan-model";

/**
 * Delivery challans: create one from a lead or issued tax invoice (data comes from the database) and
 * review saved challans. PDF output is the browser's print dialog; no file is stored.
 */
export function DeliveryChallanPage({
  leads,
  companyName,
  stamps,
  onNotify,
}: {
  leads: DemoRecord[];
  companyName: string;
  stamps: ChallanStamp[];
  onNotify: (message: string) => void;
}) {
  const [printing, setPrinting] = useState<ApiChallan | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!printing) return;
    const timer = window.setTimeout(() => window.print(), 100);
    const clear = () => setPrinting(null);
    window.addEventListener("afterprint", clear);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", clear);
    };
  }, [printing]);

  return (
    <div className="challan-page" id="challan-source">
      <div className="challan-page-heading">
        <div>
          <p className="eyebrow">OPERATIONS</p>
          <h1>Create delivery challan</h1>
          <p className="page-description">
            Choose a lead or issued tax invoice. Addresses, contact, goods, quantities left to dispatch and company
            details are filled from it; review them, then save.
          </p>
        </div>
      </div>
      <ChallanCreate
        leads={leads}
        stamps={stamps}
        companyName={companyName}
        externalRefresh={reloadKey}
        onSaved={(created) => {
          setReloadKey((value) => value + 1);
          onNotify(`Challan ${created.code} saved for ${created.taxInvoice.code}. Choose “Save as PDF” in the print dialog.`);
          setPrinting(created);
        }}
      />
      <ChallanList
        reloadKey={reloadKey}
        onPrint={setPrinting}
        onChanged={() => setReloadKey((value) => value + 1)}
        onNotify={onNotify}
      />
      {printing && <ChallanPrintout challan={printing} stamps={stamps} />}
    </div>
  );
}
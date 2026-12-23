"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@crms/ui";
import type { ApiOrder, ApiOrderDetail } from "./order-tracking-api";
import { nextStage } from "./order-tracking-model";
import { OrderCreateDialog } from "./OrderCreateDialog";
import { OrderDetailsDialog } from "./OrderDetailsDialog";
import { OrderList } from "./OrderList";
import { StageDialog } from "./StageDialog";

/**
 * Order tracking: one order per accepted quotation, with its fulfillment stages, SLA and linked dispatch
 * documents. All records, filters and totals come from the database through the API.
 */
export function OrderTrackingPage({
  reloadKey,
  defaultAssignee,
  isAdmin,
  canWrite,
  onCreateTourChange,
  onNotify,
}: {
  reloadKey: number;
  defaultAssignee: string;
  isAdmin: boolean;
  canWrite: boolean;
  onCreateTourChange: (open: boolean) => void;
  onNotify: (message: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [presetQuotationCode, setPresetQuotationCode] = useState("");
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [stageOrder, setStageOrder] = useState<ApiOrder | null>(null);
  const [listReload, setListReload] = useState(0);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("quotation") ?? "";
    if (/^QT-\d{1,12}$/.test(code)) {
      setPresetQuotationCode(code);
      setCreating(true);
    }
  }, []);

  useEffect(() => {
    onCreateTourChange(creating);
    return () => onCreateTourChange(false);
  }, [creating, onCreateTourChange]);

  const changed = () => setListReload((value) => value + 1);
  const stage = stageOrder ? nextStage(stageOrder) : null;

  return (
    <div className="order-tracking-page" data-tour="order-page">
      <div className="quote-page-heading order-tracking-heading">
        <div>
          <p className="eyebrow">FULFILLMENT</p>
          <h1>Order tracking</h1>
          <p>Track invoice-linked fulfillment, stage ownership, and SLA progress.</p>
        </div>
        <div className="order-tracking-heading-actions">
          {isAdmin && (
            <Link className="leads-action-secondary" href="/settings/workflows">
              Configure workflow
            </Link>
          )}
          {canWrite && (
            <Button className="primary-button order-tracking-create-button" onClick={() => setCreating(true)}>
              + Create order
            </Button>
          )}
        </div>
      </div>

      <OrderList
        reloadKey={reloadKey + listReload}
        canWrite={canWrite}
        onOpen={setOpenCode}
        onUpdateNext={setStageOrder}
        onCreate={() => {
          setPresetQuotationCode("");
          setCreating(true);
        }}
        onNotify={onNotify}
      />

      {creating && (
        <OrderCreateDialog
          defaultAssignee={defaultAssignee}
          {...(presetQuotationCode ? { presetQuotationCode } : {})}
          onClose={() => {
            setCreating(false);
            setPresetQuotationCode("");
          }}
          onCreated={(order: ApiOrderDetail) => {
            setCreating(false);
            changed();
            setOpenCode(order.code);
            onNotify(`Order ${order.code} created for ${order.quotationCode || "the quotation"}`);
          }}
        />
      )}
      {openCode && (
        <OrderDetailsDialog
          code={openCode}
          canWrite={canWrite}
          reloadKey={reloadKey}
          onClose={() => setOpenCode(null)}
          onChanged={changed}
          onNotify={onNotify}
        />
      )}
      {stageOrder && stage && (
        <StageDialog
          order={stageOrder}
          stage={stage}
          onClose={() => setStageOrder(null)}
          onSaved={(order) => {
            setStageOrder(null);
            changed();
            onNotify(`${order.currentStage?.name ?? stage.name} updated on ${order.code}`);
          }}
        />
      )}
    </div>
  );
}
